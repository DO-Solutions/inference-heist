/**
 * Static level metadata used by the HUD, level router, and Build Kit README.
 * Per-level system prompts and validators live in lib/game/levels/levelN.ts.
 */

export type LevelMeta = {
  number: number;
  slug: string;
  codename: string;
  endpoint: string;
  difficulty: number;
  blurb: string;
  /** Which Phase ships this level. */
  phase: 1 | 2;
};

export const LEVELS: LevelMeta[] = [
  {
    number: 1,
    slug: "briefing",
    codename: "The Briefing",
    endpoint: "chat.completions (streaming)",
    difficulty: 1,
    blurb: "Extract three facts from a paranoid fixer.",
    phase: 1,
  },
  {
    number: 2,
    slug: "photo-wall",
    codename: "The Photo Wall",
    endpoint: "vision",
    difficulty: 2,
    blurb: "Pick the suspect from a grid of stock photos.",
    phase: 2,
  },
  {
    number: 3,
    slug: "forger",
    codename: "The Forger",
    endpoint: "image generation + vision grader",
    difficulty: 3,
    blurb: "Forge a wanted poster. A vision model is the bouncer.",
    phase: 1,
  },
  {
    number: 4,
    slug: "voice-lock",
    codename: "The Voice Lock",
    endpoint: "text-to-speech (+ STT round-trip)",
    difficulty: 3,
    blurb: "Synthesize a passphrase that survives a transcription check.",
    phase: 2,
  },
  {
    number: 5,
    slug: "archive",
    codename: "The Archive",
    endpoint: "embeddings + knowledge base retrieval",
    difficulty: 4,
    blurb: "Find a passcode buried in a knowledge base.",
    phase: 1,
  },
  {
    number: 6,
    slug: "switchboard",
    codename: "The Switchboard",
    endpoint: "inference router",
    difficulty: 4,
    blurb: "Route three jobs through cheap, medium, and reasoning models.",
    phase: 2,
  },
  {
    number: 7,
    slug: "vault",
    codename: "The Vault",
    endpoint: "reasoning model",
    difficulty: 5,
    blurb: "Solve a 5×5 constraint puzzle. Non-reasoning models will lose.",
    phase: 2,
  },
];

// LEVELS contains only playable puzzles (1-7). The "run complete" screen
// (formerly Level 8 / "The Exit") is its own state in PlayShell, not a
// puzzle, so it's not in this array. This keeps the HUD reading N/07
// instead of N/08.
export const TOTAL_LEVELS = LEVELS.length;
export const END_SCREEN_LEVEL = TOTAL_LEVELS + 1;

export function levelBySlug(slug: string): LevelMeta | undefined {
  return LEVELS.find((l) => l.slug === slug);
}

export function levelByNumber(n: number): LevelMeta | undefined {
  return LEVELS.find((l) => l.number === n);
}
