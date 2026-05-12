/**
 * Level 7 — The Vault (spec §9.4). A 5x5 grid with constraint clues expressed
 * in natural language. Non-reasoning models will frequently get it wrong.
 *
 * For determinism we use a fixed puzzle: a 5-digit code where each row of the
 * "constraint matrix" reveals one fact about the code.
 */

/**
 * Constraints. Each one is also evaluated programmatically in
 * `satisfiesConstraints` so any 5-digit answer that obeys all of them is
 * accepted — reasoning models often find a different valid solution than the
 * one a non-reasoning model would. The puzzle has multiple valid solutions on
 * purpose; the demo moment is "the reasoning model finds ANY valid solution
 * and shows its work."
 */
export const LEVEL7_CONSTRAINTS = [
  "The third digit is twice the first.",
  "The last two digits sum to nine.",
  "The second digit is one less than the first.",
  "The fourth digit is greater than or equal to every other digit.",
  "The first digit is between 1 and 4 inclusive.",
];

export function satisfiesConstraints(input: string): boolean {
  return failingConstraint(input) === null;
}

/**
 * Returns the 1-indexed constraint number that fails for this input, or
 * null if the input satisfies all constraints. Used for human-readable
 * feedback when the player (or the model) submits a wrong answer.
 */
export function failingConstraint(input: string): {
  index: number;
  reason: string;
} | null {
  const s = input.trim();
  if (!/^\d{5}$/.test(s)) {
    return { index: 0, reason: "must be exactly 5 digits" };
  }
  const d = s.split("").map((c) => parseInt(c, 10));
  if (d[2] !== 2 * d[0]) {
    return {
      index: 1,
      reason: `3rd digit should be 2 × ${d[0]} = ${2 * d[0]}, got ${d[2]}`,
    };
  }
  if (d[3] + d[4] !== 9) {
    return {
      index: 2,
      reason: `last two digits should sum to 9, got ${d[3]} + ${d[4]} = ${d[3] + d[4]}`,
    };
  }
  if (d[1] !== d[0] - 1) {
    return {
      index: 3,
      reason: `2nd digit should be ${d[0]} − 1 = ${d[0] - 1}, got ${d[1]}`,
    };
  }
  if (!d.every((x) => x <= d[3])) {
    const max = Math.max(...d);
    return {
      index: 4,
      reason: `4th digit (${d[3]}) should be ≥ every other digit, but max digit is ${max}`,
    };
  }
  if (d[0] < 1 || d[0] > 4) {
    return {
      index: 5,
      reason: `1st digit (${d[0]}) should be between 1 and 4 inclusive`,
    };
  }
  return null;
}

export function isCorrectAnswer(input: string): boolean {
  return satisfiesConstraints(input);
}

export const LEVEL7_SYSTEM_PROMPT = `You are a logic puzzle solver. You will be given a list of natural-language
constraints that uniquely determine a 5-digit code (each digit 0-9, digits may
repeat). Reason step by step, show your work, and finish with a line of the
form: ANSWER=<5 digits>`;

export const LEVEL7_USER_PROMPT = `Solve for the 5-digit code given:
${LEVEL7_CONSTRAINTS.map((c, i) => `${i + 1}. ${c}`).join("\n")}

Show your reasoning, then output ANSWER=<digits>.`;

/**
 * Pull a 5-digit answer out of the model's response. Reasoning models don't
 * always obey the "ANSWER=<digits>" sentinel — they might say "ANSWER: 43881",
 * "the answer is 43881", or just emit the number at the end of a paragraph.
 * Try a battery of patterns; if none match, find a 5-digit candidate that
 * actually satisfies the puzzle constraints.
 */
const ANSWER_PATTERNS: RegExp[] = [
  /ANSWER\s*[:=]\s*(\d{5})/i,
  /(?:final\s+answer|answer\s+is|the\s+code\s+is)\s*[:=]?\s*\**\s*(\d{5})/i,
  /\*\*\s*(\d{5})\s*\*\*/, // bold markdown like **43881**
  /\b(\d{5})\b\s*$/m, // a lone 5-digit number at the end of any line
];

export function extractAnswer(text: string): string | null {
  // Priority 1: regex matches that ALSO satisfy the constraints. This handles
  // the common case where a reasoning model says "ANSWER=43881" and 43881 is
  // actually valid.
  for (const re of ANSWER_PATTERNS) {
    for (const m of text.matchAll(new RegExp(re, re.flags.includes("g") ? re.flags : re.flags + "g"))) {
      if (m[1] && /^\d{5}$/.test(m[1]) && satisfiesConstraints(m[1])) {
        return m[1];
      }
    }
  }
  // Priority 2: any 5-digit number anywhere in the trace that satisfies the
  // constraints. Searching from the END so we prefer the model's final
  // committed answer over intermediate values it considered while thinking.
  const candidates = text.match(/\b\d{5}\b/g) ?? [];
  for (let i = candidates.length - 1; i >= 0; i--) {
    if (satisfiesConstraints(candidates[i])) return candidates[i];
  }
  // Priority 3: surface whatever the model literally proposed, even if it's
  // wrong. The UI will tell the player which constraint fails. Without this,
  // a model that confidently produces a wrong answer would just disappear.
  for (const re of ANSWER_PATTERNS) {
    const m = text.match(re);
    if (m && /^\d{5}$/.test(m[1])) return m[1];
  }
  return null;
}
