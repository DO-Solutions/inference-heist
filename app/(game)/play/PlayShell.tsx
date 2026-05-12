"use client";

import { useEffect, useState } from "react";
import { HUD } from "@/components/shared/HUD";
import { TransparencyDrawer } from "@/components/shared/TransparencyDrawer";
import { Bootstrap } from "@/components/shared/Bootstrap";
import { LevelComplete } from "@/components/shared/LevelComplete";
import { HintBox } from "@/components/shared/HintBox";
import { Level1 } from "@/components/levels/Level1";
import { Level2 } from "@/components/levels/Level2";
import { Level3 } from "@/components/levels/Level3";
import { Level4 } from "@/components/levels/Level4";
import { Level5 } from "@/components/levels/Level5";
import { Level6 } from "@/components/levels/Level6";
import { Level7 } from "@/components/levels/Level7";
import { Level8 } from "@/components/levels/Level8";
import type { CatalogModel } from "@/lib/inference/models";
import { useRun } from "@/lib/game/store";
import { END_SCREEN_LEVEL, LEVELS, levelByNumber } from "@/lib/game/levels";
import type { ScoreBreakdown } from "@/lib/game/scoring";

interface Props {
  catalog: CatalogModel[];
}

type PendingSummary = {
  level: number;
  breakdown: ScoreBreakdown;
  facts?: Record<string, string>;
  modelUsed?: string;
};

export function PlayShell({ catalog }: Props) {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);

  const runId = useRun((s) => s.runId);
  const currentLevel = useRun((s) => s.currentLevel);
  const completeLevel = useRun((s) => s.completeLevel);
  const advanceTo = useRun((s) => s.advanceTo);
  const apiCallLog = useRun((s) => s.apiCallLog);

  const [pending, setPending] = useState<PendingSummary | null>(null);

  if (!hydrated) return null;
  if (!runId) return <Bootstrap />;

  // End screen — has its own header, stats, and leaderboard. Skip the
  // gameplay chrome (HUD / transparency drawer / hint pill) since the player
  // has finished the run.
  if (currentLevel >= END_SCREEN_LEVEL) return <Level8 />;

  if (pending) {
    const meta = levelByNumber(pending.level);
    const nextNumber = pending.level + 1;
    return (
      <>
        <HUD />
        <LevelComplete
          level={pending.level}
          codename={meta?.codename ?? `Level ${pending.level}`}
          breakdown={pending.breakdown}
          facts={pending.facts}
          modelUsed={pending.modelUsed}
          next={{
            label:
              nextNumber > LEVELS.length
                ? "see your final score →"
                : `proceed to level ${String(nextNumber).padStart(2, "0")} →`,
            onClick: () => {
              advanceTo(nextNumber);
              setPending(null);
            },
          }}
        />
        <TransparencyDrawer />
      </>
    );
  }

  // Helper: take a level's onComplete payload, write the result to the store,
  // and stage a pending summary.
  function finish(
    level: number,
    args: {
      solved: boolean;
      difficulty: number;
      attempts: number;
      tokens: number;
      cost: number;
      modelUsed?: string;
      facts?: Record<string, string>;
    }
  ) {
    const startedAt =
      apiCallLog.find((c) => c.level === level)?.at ?? Date.now();
    const time_ms = Math.max(1000, Date.now() - startedAt);
    // Each revealed hint counts as +1 attempt in the scoring formula.
    const hintsUsed = useRun.getState().hintsRevealed[level] ?? 0;
    const stored = completeLevel({
      level,
      solved: args.solved,
      difficulty: args.difficulty,
      time_ms,
      tokens_spent: args.tokens,
      cost_usd: args.cost,
      attempts: args.attempts + hintsUsed,
      modelUsed: args.modelUsed,
    });
    setPending({
      level,
      breakdown: stored.breakdown,
      facts: args.facts,
      modelUsed: args.modelUsed,
    });
  }

  let body: React.ReactNode;
  switch (currentLevel) {
    case 1:
      body = (
        <Level1
          catalog={catalog}
          onComplete={({ facts, attempts, modelUsed, tokens, cost }) =>
            finish(1, {
              solved: Object.keys(facts).length === 3,
              difficulty: 1,
              attempts,
              tokens,
              cost,
              modelUsed,
              facts,
            })
          }
        />
      );
      break;
    case 2:
      body = (
        <Level2
          catalog={catalog}
          onComplete={({ solved, attempts, tokens, cost, visionModel }) =>
            finish(2, {
              solved,
              difficulty: 2,
              attempts,
              tokens,
              cost,
              modelUsed: visionModel,
            })
          }
        />
      );
      break;
    case 3:
      body = (
        <Level3
          catalog={catalog}
          onComplete={({ passed, attempts, tokens, cost, imageModel, visionModel }) =>
            finish(3, {
              solved: passed,
              difficulty: 3,
              attempts,
              tokens,
              cost,
              modelUsed: `${imageModel} → ${visionModel}`,
            })
          }
        />
      );
      break;
    case 4:
      body = (
        <Level4
          catalog={catalog}
          onComplete={({ solved, attempts, tokens, cost, judgeModel, ttsModel }) =>
            finish(4, {
              solved,
              difficulty: 3,
              attempts,
              tokens,
              cost,
              modelUsed: `${ttsModel} + ${judgeModel}`,
            })
          }
        />
      );
      break;
    case 5:
      body = (
        <Level5
          catalog={catalog}
          onComplete={({ solved, attempts, tokens, cost, synthesisModel }) =>
            finish(5, {
              solved,
              difficulty: 4,
              attempts,
              tokens,
              cost,
              modelUsed: synthesisModel,
            })
          }
        />
      );
      break;
    case 6:
      body = (
        <Level6
          catalog={catalog}
          onComplete={({ solved, attempts, tokens, cost, routing }) =>
            finish(6, {
              solved,
              difficulty: 4,
              attempts,
              tokens,
              cost,
              modelUsed: Object.values(routing).join(" / "),
            })
          }
        />
      );
      break;
    case 7:
      body = (
        <Level7
          catalog={catalog}
          onComplete={({ solved, attempts, tokens, cost, modelUsed }) =>
            finish(7, {
              solved,
              difficulty: 5,
              attempts,
              tokens,
              cost,
              modelUsed,
            })
          }
        />
      );
      break;
    default:
      // Unreachable: currentLevel >= END_SCREEN_LEVEL is short-circuited at
      // the top of the function. Treat anything unexpected as the end screen.
      body = <Level8 />;
      break;
  }

  // Hints are available on every gameplay level (1-7).
  const showHints = currentLevel >= 1 && currentLevel <= LEVELS.length;

  return (
    <>
      <HUD />
      <main className="flex flex-1 min-h-0">{body}</main>
      <TransparencyDrawer />
      {showHints && <HintBox level={currentLevel} />}
    </>
  );
}
