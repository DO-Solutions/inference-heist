"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { hintsFor } from "@/lib/game/levels/hints";
import { useRun } from "@/lib/game/store";
import { cn } from "@/lib/utils/cn";

interface HintBoxProps {
  /** Which level's hints to surface. Hide entirely when no hints are defined. */
  level: number;
}

/* Visually matched to the TransparencyDrawer trigger:
 *   - same right-edge vertical pill treatment
 *   - same rounded-l-md, vertical-rl writing mode, dot + counter stack
 *   - offset above the drawer pill so both are visible at the same time
 */
export function HintBox({ level }: HintBoxProps) {
  const hints = hintsFor(level);
  const revealed = useRun((s) => s.hintsRevealed[level] ?? 0);
  const revealHint = useRun((s) => s.revealHint);
  const [open, setOpen] = useState(false);

  if (hints.length === 0) return null;
  const remaining = hints.length - revealed;
  const shown = hints.slice(0, revealed);

  // The transparency-drawer pill is centered at 50% and is ~200px tall (with
  // its rotated "show your work" text + dot + counter). To stack the hint
  // pill cleanly above it with a visible ~16px gap, we anchor the hint pill's
  // BOTTOM at `calc(50% - 116px)` (drawer-top minus 16px).
  //
  // The popover is anchored independently to viewport center so a tall hint
  // panel doesn't clip off the top of the screen.
  const pillAnchor: React.CSSProperties = {
    top: "calc(50% - 116px)",
    transform: "translateY(-100%)",
  };
  const popoverAnchor: React.CSSProperties = {
    top: "50%",
    transform: "translateY(-50%)",
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={open ? "hide hints" : "show hints"}
        aria-expanded={open}
        className={cn(
          "fixed right-0 z-30",
          "bg-bg-panel border border-r-0 border-border",
          "rounded-l-md px-2 py-4",
          "flex flex-col items-center gap-2",
          "hover:bg-bg-elevated transition-colors"
        )}
        style={pillAnchor}
      >
        <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-fg-dim rotate-180 [writing-mode:vertical-rl]">
          need a hint?
        </span>
        <span
          className={cn(
            "h-1.5 w-1.5 rounded-full",
            revealed > 0 ? "bg-primary" : "bg-fg-dim",
            revealed === 0 && "animate-pulse"
          )}
        />
        <span className="font-mono text-[10px] text-fg-muted tabular-nums">
          {revealed}/{hints.length}
        </span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="hints"
          className={cn(
            "fixed right-12 z-30",
            "w-[360px] max-w-[calc(100vw-4rem)]",
            "max-h-[calc(100vh-3rem)] overflow-y-auto",
            "rounded-2xl border border-border bg-bg-panel/95 backdrop-blur-md",
            "shadow-[0_8px_32px_rgba(0,0,0,0.45)]",
            "p-5"
          )}
          style={popoverAnchor}
        >
          <div className="flex items-center justify-between mb-3">
            <p className="text-[10px] uppercase tracking-[0.22em] text-fg-muted">
              hints · level {String(level).padStart(2, "0")}
            </p>
            <span className="text-[10px] font-mono text-fg-dim tabular-nums">
              {revealed}/{hints.length}
            </span>
          </div>

          {shown.length === 0 ? (
            <p className="text-sm text-fg-muted leading-relaxed mb-4">
              Stuck? Reveal a hint. Each hint counts as one extra attempt in the
              level&rsquo;s score.
            </p>
          ) : (
            <ol className="space-y-3 mb-4">
              {shown.map((h, i) => (
                <li key={i} className="flex gap-3">
                  <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-primary mt-1 shrink-0">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <p className="text-sm text-fg leading-relaxed">{h}</p>
                </li>
              ))}
            </ol>
          )}

          <div className="flex items-center justify-between gap-2">
            {remaining > 0 ? (
              <Button
                size="sm"
                onClick={() => revealHint(level)}
                className="flex-1"
              >
                Reveal hint {revealed + 1} of {hints.length}
              </Button>
            ) : (
              <p className="flex-1 text-xs text-fg-muted">
                That&rsquo;s every hint. You&rsquo;ve got this.
              </p>
            )}
            <Button
              size="sm"
              variant="outline"
              onClick={() => setOpen(false)}
              aria-label="close hints"
            >
              Close
            </Button>
          </div>
        </div>
      )}
    </>
  );
}
