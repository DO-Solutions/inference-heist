"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRun } from "@/lib/game/store";
import { TOTAL_LEVELS } from "@/lib/game/levels";
import { cn } from "@/lib/utils/cn";

export interface HUDProps {
  /** Optional per-level extras (e.g. facts collected in Level 1). */
  trailing?: React.ReactNode;
}

export function HUD({ trailing }: HUDProps) {
  const state = useRun();
  const elapsed = useElapsed(state.startedAtMs);

  return (
    <header className="sticky top-0 z-30 backdrop-blur-md bg-bg/85 border-b border-border">
      <div className="max-w-screen-2xl mx-auto px-6 py-3 flex items-center gap-x-6 gap-y-2 flex-wrap">
        {/* DigitalOcean brand chip — links to the home page; visible on every
            gameplay screen so the operator always knows whose platform they're
            on. */}
        <Link
          href="/"
          aria-label="DigitalOcean — The Inference Heist (home)"
          className="flex items-center gap-2 group"
        >
          <Image
            src="/brand/digitalocean-icon.svg"
            alt=""
            width={22}
            height={22}
            aria-hidden
            className="opacity-90 group-hover:opacity-100 transition-opacity"
          />
        </Link>

        <Divider />

        <div className="flex items-center gap-3 min-w-0">
          <Pulse />
          <div className="flex flex-col leading-tight">
            <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-fg-dim">
              operative
            </span>
            <span className="font-mono text-sm text-fg truncate max-w-[180px]">
              {state.displayName || "—"}
            </span>
          </div>
        </div>

        <Divider />

        <Stat
          label="level"
          value={`${String(state.currentLevel).padStart(2, "0")}/${String(TOTAL_LEVELS).padStart(2, "0")}`}
        />
        <Stat
          label="score"
          value={state.totalScore.toLocaleString()}
          highlight
        />
        <Stat label="tokens" value={state.totalTokens.toLocaleString()} />
        <Stat label="cost" value={`$${state.totalCostUsd.toFixed(4)}`} />
        <Stat label="elapsed" value={elapsed} />

        <div className="ml-auto flex items-center gap-3">{trailing}</div>
      </div>
    </header>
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
    <div className="flex flex-col leading-tight">
      <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-fg-dim">
        {label}
      </span>
      <span
        className={cn(
          "font-mono text-sm tabular-nums",
          highlight ? "text-primary" : "text-fg"
        )}
      >
        {value}
      </span>
    </div>
  );
}

function Divider() {
  return <div className="hidden sm:block h-6 w-px bg-border" aria-hidden />;
}

function Pulse() {
  return (
    <span className="relative inline-flex h-2.5 w-2.5">
      <span className="absolute inset-0 rounded-full bg-accent opacity-40 animate-ping" />
      <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-accent" />
    </span>
  );
}

export function FactsCollected({
  collected,
  total,
}: {
  collected: number;
  total: number;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-fg-dim">
        facts
      </span>
      <div className="flex gap-1">
        {Array.from({ length: total }).map((_, i) => (
          <span
            key={i}
            className={cn(
              "h-2 w-6 rounded-full transition-colors",
              i < collected ? "bg-primary" : "bg-border-strong"
            )}
          />
        ))}
      </div>
    </div>
  );
}

function useElapsed(startedAtMs: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  if (!startedAtMs) return "00:00";
  const ms = Math.max(0, now - startedAtMs);
  const s = Math.floor(ms / 1000);
  const mm = String(Math.floor(s / 60)).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  return `${mm}:${ss}`;
}
