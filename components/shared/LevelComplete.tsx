"use client";

import { Button } from "@/components/ui/button";
import type { ScoreBreakdown } from "@/lib/game/scoring";
import { useRun } from "@/lib/game/store";
import { cn } from "@/lib/utils/cn";

interface Props {
  level: number;
  codename: string;
  breakdown: ScoreBreakdown;
  facts?: Record<string, string>;
  modelUsed?: string;
  next?: { label: string; onClick: () => void };
}

export function LevelComplete({
  level,
  codename,
  breakdown,
  facts,
  modelUsed,
  next,
}: Props) {
  const hintsUsed = useRun((s) => s.hintsRevealed[level] ?? 0);
  return (
    <div className="flex-1 flex items-center justify-center px-6 py-12">
      <div className="w-full max-w-xl">
        <p className="font-mono text-xs uppercase tracking-[0.22em] text-primary mb-3">
          level {String(level).padStart(2, "0")} cleared
        </p>
        <h2 className="font-mono text-4xl mb-2">{codename}.</h2>
        <p className="text-fg-muted mb-8">
          the formula breakdown — see why fast + cheap wins.
        </p>

        <div className="space-y-3 mb-8">
          <BreakdownRow label="base (difficulty × 1000)" value={breakdown.base} />
          <BreakdownRow label="speed multiplier" value={breakdown.speed} suffix="×" />
          <BreakdownRow
            label="efficiency multiplier"
            value={breakdown.efficiency}
            suffix="×"
          />
          <BreakdownRow
            label={
              hintsUsed > 0
                ? `attempt penalty (incl. ${hintsUsed} hint${hintsUsed === 1 ? "" : "s"})`
                : "attempt penalty"
            }
            value={breakdown.attemptPenalty}
            suffix="×"
          />
          <div className="border-t border-border pt-3 flex items-center justify-between">
            <span className="font-mono text-sm text-fg">total</span>
            <span className="font-mono text-3xl text-accent tabular-nums">
              {breakdown.total.toLocaleString()}
            </span>
          </div>
        </div>

        {facts && Object.keys(facts).length > 0 && (
          <div className="mb-8 rounded-sm border border-border bg-bg-panel/60 p-4">
            <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-fg-dim mb-3">
              facts on file
            </p>
            <dl className="grid grid-cols-1 gap-2">
              {Object.entries(facts).map(([k, v]) => (
                <div key={k} className="font-mono text-xs">
                  <span className="text-fg-dim">{k}: </span>
                  <span className="text-fg">{v}</span>
                </div>
              ))}
            </dl>
          </div>
        )}

        {modelUsed && (
          <p className="font-mono text-[10px] text-fg-dim mb-6">
            cleared with {modelUsed}.
          </p>
        )}

        {next && (
          <Button size="lg" onClick={next.onClick} variant="accent">
            {next.label}
          </Button>
        )}
      </div>
    </div>
  );
}

function BreakdownRow({
  label,
  value,
  suffix,
}: {
  label: string;
  value: number;
  suffix?: string;
}) {
  return (
    <div className="flex items-center justify-between">
      <span className="font-mono text-xs uppercase tracking-[0.18em] text-fg-muted">
        {label}
      </span>
      <span
        className={cn(
          "font-mono text-sm tabular-nums",
          value < 1 && suffix === "×" ? "text-warn" : "text-fg"
        )}
      >
        {value.toLocaleString(undefined, {
          maximumFractionDigits: 2,
        })}
        {suffix ?? ""}
      </span>
    </div>
  );
}
