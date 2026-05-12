"use client";

import Image from "next/image";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { useRun } from "@/lib/game/store";
import { LEVELS } from "@/lib/game/levels";
import { cn } from "@/lib/utils/cn";

type Entry = {
  runId: string;
  displayName: string;
  totalScore: number;
  totalCostUsd: number;
  modelsUsed: string[];
  completedAtMs: number | null;
};

export function Level8() {
  const state = useRun();
  const resetRun = useRun((s) => s.resetRun);

  const [submitting, setSubmitting] = useState(true);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [entries, setEntries] = useState<Entry[] | null>(null);

  // Submit score on mount, then fetch the (now updated) leaderboard.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await fetch("/api/score", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(scorePayload(state)),
        }).then((r) => r.json()).then((j) => {
          if (!cancelled) setPersisted(Boolean(j.persisted));
        });
      } catch {
        if (!cancelled) setPersisted(false);
      } finally {
        if (!cancelled) setSubmitting(false);
      }

      try {
        const res = await fetch("/api/leaderboard", { cache: "no-store" });
        if (!res.ok) throw new Error(String(res.status));
        const j = (await res.json()) as { entries: Entry[] };
        if (!cancelled) setEntries(j.entries);
      } catch {
        if (!cancelled) setEntries([]);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const cleared = LEVELS.filter((l) => state.levelResults[l.number]?.solved);
  // LEVELS now contains only playable puzzles (1-7) — the end screen is
  // its own state, not in the array. So this is just the puzzle count.
  const totalPuzzles = LEVELS.length;

  // If the leaderboard is empty (no DB), fake an entries list that has just
  // this player so the UI is never empty.
  const displayEntries = useMemo<Entry[]>(() => {
    if (entries && entries.length > 0) return entries;
    return [
      {
        runId: state.runId || "local",
        displayName: state.displayName || "operative",
        totalScore: state.totalScore,
        totalCostUsd: state.totalCostUsd,
        modelsUsed: collectModelsUsed(state),
        completedAtMs: Date.now(),
      },
    ];
  }, [entries, state]);

  const playerIndex = displayEntries.findIndex((e) => e.runId === state.runId);
  const playerRank = playerIndex >= 0 ? playerIndex + 1 : null;

  const elapsedMs = state.startedAtMs ? Date.now() - state.startedAtMs : 0;
  const elapsed = formatElapsed(elapsedMs);

  return (
    <main className="relative flex-1 flex flex-col">
      <div className="absolute inset-0 dot-grid pointer-events-none" aria-hidden />
      <div className="relative z-10 max-w-5xl w-full mx-auto px-6 py-10">
        <Image
          src="/brand/digitalocean-logo.svg"
          alt="DigitalOcean"
          width={140}
          height={24}
          priority
          className="h-6 w-auto opacity-90 mb-10"
        />
        <header className="mb-10">
          <p className="text-xs uppercase tracking-[0.32em] text-fg-muted mb-3">
            The exit · run complete
          </p>
          <h1 className="text-5xl font-medium tracking-tight mb-3">
            Nice work, <span className="text-primary">{state.displayName || "operative"}</span>.
          </h1>
          <p className="text-fg-muted max-w-prose">
            You cleared {cleared.length} of {totalPuzzles} levels and
            exercised{" "}
            {summarizeModalities(state)}{" "}
            against real DigitalOcean Serverless Inference endpoints.
          </p>
        </header>

        <section className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-10">
          <Stat label="Final score" value={state.totalScore.toLocaleString()} highlight />
          <Stat label="Total cost" value={`$${state.totalCostUsd.toFixed(4)}`} />
          <Stat label="Time" value={elapsed} />
          <Stat label="Levels cleared" value={`${cleared.length}/${totalPuzzles}`} />
        </section>

        <LeaderboardPanel
          entries={displayEntries}
          activeRunId={state.runId}
          submitting={submitting}
          persisted={persisted}
          playerRank={playerRank}
        />

        <div className="flex flex-wrap gap-3 mt-10">
          <Button
            onClick={() => {
              resetRun();
            }}
            size="lg"
          >
            Play again
          </Button>
          <Button asChild size="lg" variant="outline">
            <a href="/leaderboard">Full leaderboard</a>
          </Button>
        </div>
      </div>
    </main>
  );
}

function Stat({
  label,
  value,
  highlight,
}: {
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <div className="rounded-2xl border border-border bg-bg-panel/60 p-5">
      <p className="text-[10px] uppercase tracking-[0.22em] text-fg-muted mb-2">
        {label}
      </p>
      <p
        className={cn(
          "text-3xl font-medium tabular-nums tracking-tight",
          highlight ? "text-primary" : "text-fg"
        )}
      >
        {value}
      </p>
    </div>
  );
}

function LeaderboardPanel({
  entries,
  activeRunId,
  submitting,
  persisted,
  playerRank,
}: {
  entries: Entry[];
  activeRunId: string;
  submitting: boolean;
  persisted: boolean | null;
  playerRank: number | null;
}) {
  const playerRowRef = useRef<HTMLTableRowElement>(null);

  // Auto-scroll the player's row into view on mount.
  useEffect(() => {
    const node = playerRowRef.current;
    if (!node) return;
    const t = setTimeout(() => {
      node.scrollIntoView({ block: "center", behavior: "smooth" });
    }, 300);
    return () => clearTimeout(t);
  }, [playerRank]);

  return (
    <section className="rounded-2xl border border-border bg-bg-panel/40 overflow-hidden">
      <header className="flex items-center justify-between px-5 py-4 border-b border-border">
        <div>
          <p className="text-[10px] uppercase tracking-[0.22em] text-fg-muted">
            Leaderboard · Top {Math.min(entries.length, 50)}
          </p>
          <p className="text-fg mt-0.5 text-sm">
            {submitting
              ? "submitting your run…"
              : persisted === false
                ? "leaderboard not configured — showing this run only"
                : playerRank
                  ? `you placed #${playerRank}`
                  : "your run is below"}
          </p>
        </div>
      </header>

      <div className="max-h-[440px] overflow-y-auto">
        <table className="w-full">
          <thead className="sticky top-0 bg-bg-panel z-10">
            <tr className="text-left text-[10px] uppercase tracking-[0.22em] text-fg-muted border-b border-border">
              <th className="py-3 pl-5 pr-4 w-16">Rank</th>
              <th className="py-3 pr-4">Operative</th>
              <th className="py-3 pr-4 text-right">Score</th>
              <th className="py-3 pr-4 text-right">Cost</th>
              <th className="py-3 pr-5 hidden md:table-cell">Models</th>
            </tr>
          </thead>
          <tbody className="text-sm">
            {entries.map((e, i) => {
              const isPlayer = e.runId === activeRunId;
              return (
                <tr
                  key={e.runId}
                  ref={isPlayer ? playerRowRef : undefined}
                  className={cn(
                    "border-b border-border last:border-b-0 transition-colors",
                    isPlayer
                      ? "bg-primary/10"
                      : "hover:bg-bg-elevated/40"
                  )}
                >
                  <td className="py-3 pl-5 pr-4 tabular-nums">
                    <span
                      className={cn(
                        "font-mono text-xs",
                        isPlayer ? "text-primary" : "text-fg-muted"
                      )}
                    >
                      {String(i + 1).padStart(2, "0")}
                    </span>
                  </td>
                  <td className="py-3 pr-4">
                    <span
                      className={cn(
                        isPlayer ? "text-fg font-medium" : "text-fg"
                      )}
                    >
                      {e.displayName}
                    </span>
                    {isPlayer && (
                      <span className="ml-2 text-[10px] uppercase tracking-[0.22em] text-primary">
                        you
                      </span>
                    )}
                  </td>
                  <td className="py-3 pr-4 text-right tabular-nums">
                    <span
                      className={cn(
                        "font-mono",
                        isPlayer ? "text-primary" : "text-fg"
                      )}
                    >
                      {e.totalScore.toLocaleString()}
                    </span>
                  </td>
                  <td className="py-3 pr-4 text-right tabular-nums">
                    <span className="font-mono text-fg-muted">
                      ${e.totalCostUsd.toFixed(4)}
                    </span>
                  </td>
                  <td className="py-3 pr-5 hidden md:table-cell">
                    <span className="font-mono text-xs text-fg-dim truncate block max-w-[260px]">
                      {e.modelsUsed.length > 0 ? e.modelsUsed.join(" · ") : "—"}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

// ─── helpers ──────────────────────────────────────────────────────────────

function scorePayload(state: ReturnType<typeof useRun.getState>) {
  return {
    runId: state.runId,
    displayName: state.displayName,
    startedAtMs: state.startedAtMs,
    totalScore: state.totalScore,
    totalTokens: state.totalTokens,
    totalCostUsd: state.totalCostUsd,
    apiCallLog: state.apiCallLog,
    levelResults: Object.fromEntries(
      Object.entries(state.levelResults).map(([k, v]) => [
        k,
        {
          level: v.level,
          solved: v.solved,
          score: v.score,
          time_ms: v.time_ms,
          attempts: v.attempts,
          modelUsed: v.modelUsed,
          tokens_spent: v.tokens_spent,
          cost_usd: v.cost_usd,
        },
      ])
    ),
  };
}

function collectModelsUsed(state: ReturnType<typeof useRun.getState>): string[] {
  const set = new Set<string>();
  for (const r of Object.values(state.levelResults)) {
    if (r.modelUsed) {
      for (const m of r.modelUsed.split(/[+/→·]| and /).map((s) => s.trim())) {
        if (m) set.add(m);
      }
    }
  }
  return Array.from(set);
}

function summarizeModalities(state: ReturnType<typeof useRun.getState>): string {
  const endpoints = new Set<string>();
  for (const c of state.apiCallLog) {
    const head = c.endpoint.split(/[\[.]/)[0];
    endpoints.add(head);
  }
  const friendly: Record<string, string> = {
    chat: "chat",
    embeddings: "embeddings",
    images: "image generation",
    audio: "audio",
    kb: "RAG retrieval",
  };
  const list = Array.from(endpoints).map((e) => friendly[e] ?? e);
  if (list.length === 0) return "the platform";
  if (list.length === 1) return list[0];
  if (list.length === 2) return `${list[0]} and ${list[1]}`;
  return `${list.slice(0, -1).join(", ")}, and ${list[list.length - 1]}`;
}

function formatElapsed(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}
