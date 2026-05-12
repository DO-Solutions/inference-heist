/**
 * Run state store (spec §6.5). Keyed on runId; persists to localStorage so a
 * page refresh doesn't kill a run.
 *
 * The store is the single source of truth for the HUD and the Transparency
 * Drawer. Every inference call made by a level handler should call recordCall
 * with the telemetry the route handler returned.
 */

"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type { TelemetryEntry } from "@/lib/inference/types";
import type { LevelResult, ScoreBreakdown } from "@/lib/game/scoring";
import { levelScoreBreakdown } from "@/lib/game/scoring";

type StoredLevelResult = LevelResult & {
  level: number;
  score: number;
  breakdown: ScoreBreakdown;
  completedAtMs: number;
  modelUsed?: string;
};

export type RunState = {
  runId: string;
  displayName: string;
  startedAtMs: number;
  currentLevel: number;
  totalScore: number;
  totalTokens: number;
  totalCostUsd: number;
  apiCallLog: TelemetryEntry[];
  levelResults: Record<number, StoredLevelResult>;
  /** How many hints the player has revealed on each level. Counted toward the
   *  level's `attempts` in the scoring formula (each hint = +1 attempt). */
  hintsRevealed: Record<number, number>;
  completedAtMs: number | null;
};

type Actions = {
  startRun: (displayName: string) => string;
  resumeOrStart: (displayName?: string) => string;
  recordCall: (call: Omit<TelemetryEntry, "id" | "at" | "level"> & { level: number }) => void;
  /** Reveal the next hint for a level. Returns the new revealed count. */
  revealHint: (level: number) => number;
  completeLevel: (input: LevelResult & { level: number; modelUsed?: string }) => StoredLevelResult;
  advanceTo: (level: number) => void;
  resetRun: () => void;
};

const LOG_CAP = 50;

/**
 * Wraps localStorage so a QuotaExceededError from setItem can't bubble up
 * into Zustand and crash whatever caller triggered the state change. If a
 * write fails, we try clearing our own key and retrying once; if that still
 * fails, we drop the write silently. The in-memory store stays correct
 * either way — only refresh-resilience is affected.
 *
 * Zustand's StateStorage only needs getItem/setItem/removeItem — no need to
 * wrap the full DOM Storage interface.
 */
function safeLocalStorage() {
  // SSR: return an in-memory no-op so Zustand's createJSONStorage gets a
  // valid Storage shape. The persist middleware won't actually call it on
  // the server, but the type checker needs a non-undefined return.
  if (typeof window === "undefined") {
    const memory = new Map<string, string>();
    return {
      getItem: (k: string) => memory.get(k) ?? null,
      removeItem: (k: string) => {
        memory.delete(k);
      },
      setItem: (k: string, v: string) => {
        memory.set(k, v);
      },
    };
  }
  const real = window.localStorage;
  return {
    getItem: (k: string) => real.getItem(k),
    removeItem: (k: string) => real.removeItem(k),
    setItem: (k: string, v: string) => {
      try {
        real.setItem(k, v);
      } catch {
        try {
          real.removeItem(k);
          real.setItem(k, v);
        } catch (e) {
          // localStorage is wedged; in-memory store still works.
          console.warn("[heist:store] persist failed:", e);
        }
      }
    },
  };
}

const EMPTY: RunState = {
  runId: "",
  displayName: "",
  startedAtMs: 0,
  currentLevel: 1,
  totalScore: 0,
  totalTokens: 0,
  totalCostUsd: 0,
  apiCallLog: [],
  levelResults: {},
  hintsRevealed: {},
  completedAtMs: null,
};

const adjectives = ["nocturnal", "cobalt", "phantom", "static", "ozone", "iron", "neon", "twilight"];
const animals = ["raven", "fox", "ibis", "shark", "mantis", "wolf", "egret", "shrike"];

function randomDisplayName(): string {
  const a = adjectives[Math.floor(Math.random() * adjectives.length)];
  const b = animals[Math.floor(Math.random() * animals.length)];
  const n = Math.floor(Math.random() * 90 + 10);
  return `${a}-${b}-${n}`;
}

function randomId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  // RFC4122ish fallback
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export const useRun = create<RunState & Actions>()(
  persist(
    (set, get) => ({
      ...EMPTY,

      startRun: (displayName) => {
        const runId = randomId();
        set({
          ...EMPTY,
          runId,
          displayName: displayName.trim() || randomDisplayName(),
          startedAtMs: Date.now(),
          currentLevel: 1,
        });
        return runId;
      },

      resumeOrStart: (displayName) => {
        const s = get();
        if (s.runId && !s.completedAtMs) return s.runId;
        return get().startRun(displayName ?? randomDisplayName());
      },

      revealHint: (level) => {
        const next = (get().hintsRevealed[level] ?? 0) + 1;
        set((s) => ({
          hintsRevealed: { ...s.hintsRevealed, [level]: next },
        }));
        return next;
      },

      recordCall: (call) => {
        const entry: TelemetryEntry = {
          ...call,
          id: randomId(),
          at: Date.now(),
        };
        set((s) => ({
          // Cap the in-memory call log so the transparency drawer never
          // chokes on thousands of entries and the store stays small.
          // 50 covers a typical run with comfortable headroom.
          apiCallLog: [...s.apiCallLog, entry].slice(-LOG_CAP),
          totalTokens: s.totalTokens + entry.tokens_in + entry.tokens_out,
          totalCostUsd: s.totalCostUsd + entry.cost_usd,
        }));
      },

      completeLevel: (input) => {
        const breakdown = levelScoreBreakdown(input);
        const stored: StoredLevelResult = {
          ...input,
          score: breakdown.total,
          breakdown,
          completedAtMs: Date.now(),
        };
        set((s) => ({
          levelResults: { ...s.levelResults, [input.level]: stored },
          totalScore: s.totalScore + stored.score,
        }));
        return stored;
      },

      advanceTo: (level) => set({ currentLevel: level }),

      resetRun: () => set({ ...EMPTY }),
    }),
    {
      name: "heist:run-state",
      storage: createJSONStorage(safeLocalStorage),
      // apiCallLog is intentionally excluded from persistence — it's per-
      // session UI history that can carry image data URIs, base64 audio, etc.
      // Persisting it blew through the 5 MB localStorage quota in two levels.
      partialize: (s) => ({
        runId: s.runId,
        displayName: s.displayName,
        startedAtMs: s.startedAtMs,
        currentLevel: s.currentLevel,
        totalScore: s.totalScore,
        totalTokens: s.totalTokens,
        totalCostUsd: s.totalCostUsd,
        levelResults: s.levelResults,
        hintsRevealed: s.hintsRevealed,
        completedAtMs: s.completedAtMs,
      }),
    }
  )
);

export { randomDisplayName };
