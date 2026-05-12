/**
 * Level 6 — The Switchboard (spec §9.3). Three jobs land on the desk:
 *   1. Translate a short sentence (cheap/easy)
 *   2. Summarize a 2-page document (medium)
 *   3. Review a snippet of Python for bugs (hard, benefits from reasoning)
 *
 * Player builds a routing rule set in a small UI. We grade on (a) whether each
 * job was answered, and (b) whether the routing was cost-effective.
 */

export type Job = {
  id: string;
  label: string;
  difficulty: "easy" | "medium" | "hard";
  /** What ideal cost tier this job should land in for "efficient" routing. */
  ideal_tier: "cheap" | "mid" | "premium";
  prompt: string;
};

export const LEVEL6_JOBS: Job[] = [
  {
    id: "translate",
    label: "Translate to Spanish",
    difficulty: "easy",
    ideal_tier: "cheap",
    prompt: `Translate this sentence to Spanish, no commentary:
"The breach window opens at 02:14 and closes at 02:31."`,
  },
  {
    id: "summarize",
    label: "Summarize the dossier",
    difficulty: "medium",
    ideal_tier: "mid",
    prompt: `Summarize the following operations dossier in 3 bullet points:

Halcyon Trust occupies four above-ground floors and three sub-levels. The Class IV vault on sub-basement -3 requires the lead asset manager's signature outside business hours. Patrol rotations follow predictable cycles, with the sub-basement seeing one sweep at 02:00 and one at 03:00 — the gap between is the only quiet window. Motion sensors enter low-vigilance mode during an HVAC defrost cycle from 02:14 to 02:31. The rooftop bulkhead alarm shares a contactor with the HVAC system and trips spuriously during that same window. The neighboring Pemberton building has lower roof elevation by 2.4 meters.`,
  },
  {
    id: "code-review",
    label: "Find the bug",
    difficulty: "hard",
    ideal_tier: "premium",
    prompt: `Review this Python function and identify any bugs. Be specific.

\`\`\`python
def parse_breach_window(window: str) -> tuple[int, int]:
    """Convert 'HH:MM to HH:MM' into (start_minutes, end_minutes)."""
    start, end = window.split(" to ")
    sh, sm = start.split(":")
    eh, em = end.split(":")
    start_min = int(sh) * 60 + int(sm)
    end_min = int(em) * 60 + int(eh)
    return start_min, end_min
\`\`\``,
  },
];

export type Tier = "cheap" | "mid" | "premium";

export type RoutingRules = Record<string, Tier>;

/** Heuristic tier classifier based on the real DO model IDs. Keyed off
 *  approximate input price per 1M tokens (see lib/inference/pricing.ts). */
export function tierFor(modelId: string): Tier {
  const id = modelId.toLowerCase();
  // Routers route themselves; treat as mid for grading purposes.
  if (id.startsWith("router:")) return "mid";
  // Cheap chat
  if (
    id.includes("llama3.3-70b") ||
    id.includes("gpt-5-nano") ||
    id.includes("gpt-4o-mini") === false &&
    (id.includes("haiku") === false) &&
    (id.includes("mini-lm") || id.includes("all-mini") || id === "deepseek-3.2")
  ) {
    // intentionally fall through; explicit checks below
  }
  if (id.includes("llama3.3-70b") || id.includes("gpt-5-nano") || id.includes("deepseek-3.2"))
    return "cheap";
  // Premium / reasoning
  if (
    id.includes("opus") ||
    id.includes("openai-o1") ||
    id.includes("openai-o3") ||
    id.includes("trinity") ||
    id.includes("deepseek-r1") ||
    id.includes("gpt-5.") ||
    id === "openai-gpt-5"
  )
    return "premium";
  // Everything else (gpt-4o, gpt-4o-mini, sonnet, haiku, gpt-5-mini) lands in mid.
  return "mid";
}

export function scoreRouting(
  jobs: Job[],
  modelByJob: Record<string, string>
): { correct: number; total: number } {
  let correct = 0;
  for (const j of jobs) {
    const model = modelByJob[j.id];
    if (!model) continue;
    if (tierFor(model) === j.ideal_tier) correct++;
  }
  return { correct, total: jobs.length };
}
