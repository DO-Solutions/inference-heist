/**
 * Scoring formula (spec §6.4).
 *
 *   score = base(difficulty × 1000)
 *         × speed(60s/time, clamped [0.5, 2])
 *         × efficiency(0.05/cost, clamped [0.3, 1.5])
 *         × attemptPenalty(0.85^(attempts-1))
 *
 * The pedagogical core: rewards finishing fast AND cheaply. A player who
 * uses GPT-4o for every level burns the efficiency term. A player who picks
 * Llama 3.3 for easy levels and reserves reasoning for The Vault wins.
 */

export type LevelResult = {
  solved: boolean;
  difficulty: number; // 1..5
  time_ms: number;
  tokens_spent: number;
  cost_usd: number;
  attempts: number;
};

export type ScoreBreakdown = {
  base: number;
  speed: number;
  efficiency: number;
  attemptPenalty: number;
  total: number;
};

export function levelScore(r: LevelResult): number {
  return levelScoreBreakdown(r).total;
}

export function levelScoreBreakdown(r: LevelResult): ScoreBreakdown {
  if (!r.solved) {
    return { base: 0, speed: 0, efficiency: 0, attemptPenalty: 0, total: 0 };
  }
  const base = r.difficulty * 1000;
  const speed = Math.max(0.5, Math.min(2, 60_000 / Math.max(r.time_ms, 1)));
  const efficiency = Math.max(
    0.3,
    Math.min(1.5, 0.05 / Math.max(r.cost_usd, 0.001))
  );
  const attemptPenalty = Math.pow(0.85, Math.max(0, r.attempts - 1));
  const total = Math.round(base * speed * efficiency * attemptPenalty);
  return { base, speed, efficiency, attemptPenalty, total };
}
