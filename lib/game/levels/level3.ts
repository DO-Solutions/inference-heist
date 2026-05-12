/**
 * Level 3 — The Forger (spec §8.2). Wanted poster description, image gen, then
 * a vision model grader. Pass threshold 70, 3 attempts.
 */

export const LEVEL3_DEFAULT_IMAGE_MODEL = "openai-gpt-image-1";
export const LEVEL3_DEFAULT_VISION_MODEL = "openai-gpt-4o";
export const LEVEL3_PASS_THRESHOLD = 70;
export const LEVEL3_MAX_ATTEMPTS = 3;

/** The brief shown to the player. Always the same per run for predictability. */
export const LEVEL3_BRIEF = {
  title: "WANTED — for breaking into the wrong vault",
  description:
    "A weathered detective in a grey trench coat, holding a single brass key. " +
    "A neon sign is reflected in his glasses. Light rain streaks the foreground. " +
    "Mood: noir, late-night, paranoid.",
  keyElements: [
    "weathered detective",
    "grey trench coat",
    "single brass key",
    "neon sign reflected in glasses",
    "rain",
  ],
};

export function guardSystemPrompt(description: string): string {
  return `You are a security checkpoint AI. Compare this image against the
following target description and return ONLY a JSON object:
{ "match_score": <0-100 integer>, "reasoning": "<one sentence>" }

Target description: ${description}

Score 100 = perfect match on subject, attire, props, mood, setting.
Deduct points for missing or wrong elements. Be strict.`;
}

/** Robust extraction: tries JSON.parse first, falls back to regex if the
 *  model wrapped the JSON in prose. */
export function parseGuardResponse(
  content: string
): { match_score: number; reasoning: string } | null {
  const direct = tryParseJson(content);
  if (direct) return direct;

  // Grab the first {...} block.
  const match = content.match(/\{[\s\S]*?\}/);
  if (!match) return null;
  return tryParseJson(match[0]);
}

function tryParseJson(
  s: string
): { match_score: number; reasoning: string } | null {
  try {
    const o = JSON.parse(s) as Record<string, unknown>;
    const score = typeof o.match_score === "number" ? o.match_score : NaN;
    const reasoning = typeof o.reasoning === "string" ? o.reasoning : "";
    if (Number.isFinite(score)) {
      return { match_score: Math.round(score), reasoning };
    }
  } catch {
    // pass
  }
  return null;
}
