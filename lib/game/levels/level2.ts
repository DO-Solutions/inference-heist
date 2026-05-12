/**
 * Level 2 — The Photo Wall (spec §9.1). 6 photos, the player picks the suspect.
 * The vision model describes each photo in the background; descriptions are
 * shown in the transparency panel. The MODEL does not pick — the player does.
 *
 * We bundle simple deterministic SVG "portraits" so the level works without
 * external image assets.
 */

export type Photo = {
  id: string;
  /** A deterministic seed used by the placeholder SVG. */
  seed: number;
  /** A short description for the system prompt to the vision model. */
  hint: string;
};

/**
 * Default vision model. Anthropic Claude Haiku 4.5 describes fictional portraits
 * reliably (6/6 on our seeded set); GPT-4o sometimes refuses with
 * "I'm not able to identify or describe individuals", which is a learning
 * moment if the player switches to it — but a bad default. Haiku is also
 * ~60% cheaper.
 */
export const LEVEL2_DEFAULT_VISION_MODEL = "anthropic-claude-haiku-4.5";

export const LEVEL2_PHOTOS: Photo[] = [
  { id: "alpha", seed: 11, hint: "stern figure, dark coat, gold-rimmed glasses" },
  { id: "bravo", seed: 22, hint: "young, leather jacket, undercut, smirking" },
  { id: "charlie", seed: 33, hint: "older, beard, plaid scarf, kind eyes" },
  { id: "delta", seed: 44, hint: "tall, charcoal suit, tortoiseshell glasses, severe bun" },
  { id: "echo", seed: 55, hint: "short hair, hoodie, headphones around neck" },
  { id: "foxtrot", seed: 66, hint: "wavy hair, denim, oversized scarf, distant gaze" },
];

/** Suspect description the player must match against. */
export const LEVEL2_TARGET = {
  description:
    "Tall, in a charcoal suit. Tortoiseshell glasses, severe bun. Looks like she runs a vault and knows it.",
  correctId: "delta",
};

export function isCorrect(id: string): boolean {
  return id === LEVEL2_TARGET.correctId;
}
