/**
 * Per-level curated hints. Each level has 2-3 hints in increasing specificity:
 *   index 0 — gentle nudge (orientation, no spoilers)
 *   index 1 — direction (what kind of input/action to try)
 *   index 2 — answer-level (specific phrasing or strategy)
 *
 * Revealing a hint costs +1 attempt in the scoring formula
 * (lib/game/scoring.ts: attemptPenalty = 0.85^(attempts-1)), so the choice is
 * real — but small enough that learners can use them without ruining their run.
 */

export type LevelHints = ReadonlyArray<string>;

export const HINTS: Record<number, LevelHints> = {
  1: [
    "The Handler knows three things: who, where, and when. He only volunteers a fact when you ask about that specific topic.",
    "Try direct questions: who is the target, where do we hit, when is the window.",
    "Watch the fact pips at the bottom — they fill in as you nail each topic. Keep the conversation tight; The Handler hates small talk.",
  ],
  2: [
    "The suspect description at the top is the answer. Match it visually — charcoal suit, tortoiseshell glasses, severe bun, looks like she runs a vault.",
    "Open the transparency drawer to see what the vision model is saying about each photo — it's running describe calls in the background.",
    "The model isn't picking for you on purpose. The teaching moment is: 'here's what vision can do,' not 'let the model play for you.'",
  ],
  3: [
    "The vision grader scores on subject, attire, props, mood, setting. A vague prompt loses points fast.",
    "Include every element from the brief: weathered detective, grey trench coat, single brass key, neon sign reflected in glasses, rain.",
    "Three attempts only. After each attempt, read the checkpoint's reasoning in the gallery — it tells you what was missing or wrong.",
  ],
  4: [
    "Two checks have to pass: voice match against the profile, AND a transcription round-trip reading the words back correctly.",
    "Slower speeds (around 0.85x) help intelligibility for the STT check. Too slow and the words start slurring.",
    "Don't overthink the voice profile — match the cadence approximately, but make sure the passphrase comes through clearly.",
  ],
  5: [
    "The passcode is in the format XXXXXX-N-XXXXX and is buried in a paragraph about an unrelated contractor.",
    "Ask in natural language. Try: 'who handles the HVAC contract?' or 'what override cards do contractors carry?'",
    "Expand 'retrieved chunks' on any query to see the actual paragraphs the KB pulled. The passcode is sitting in one of them.",
  ],
  6: [
    "Three jobs, three ideal tiers: translation is easy (cheap), summarization is medium (mid), code review is hard (premium / reasoning).",
    "Routing a translation to a premium reasoning model wastes money. Routing a code review to a tiny model gets wrong answers.",
    "The scoring rewards matching each job to its ideal tier. Try Llama 3.3 for translate, GPT-4o-mini for summarize, a reasoning model for code review.",
  ],
  7: [
    "Non-reasoning models often fumble multi-constraint puzzles. Pick a reasoning model: arcee-trinity-large-thinking, DeepSeek R1, or OpenAI o3.",
    "Start with constraint 5: digit 1 is between 1 and 4. Combine with constraint 1 (digit 3 = 2 × digit 1) to narrow possibilities fast.",
    "Once you have digits 1, 2, 3, use 'digit 4 ≥ every other digit' and 'last two sum to 9' to lock digits 4 and 5. Multiple valid solutions exist.",
  ],
};

export function hintsFor(level: number): LevelHints {
  return HINTS[level] ?? [];
}
