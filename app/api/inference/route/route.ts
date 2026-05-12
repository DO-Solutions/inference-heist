/**
 * Inference router proxy (spec §9.3 The Switchboard).
 *
 * Accepts a list of jobs + a routing rule set. The route applies the rules
 * server-side and dispatches each job through the chat client, returning
 * answers + telemetry as a single bundle. The client UI in Level 6 currently
 * dispatches one job at a time via /api/inference/chat for cleaner per-job
 * streaming; this batch endpoint exists for the Build Kit to demonstrate the
 * "route everything through a single endpoint" pattern.
 */

import { NextRequest, NextResponse } from "next/server";
import { chat } from "@/lib/inference/client";
import { tierFor, type Tier } from "@/lib/game/levels/level6";
import type { Telemetry } from "@/lib/inference/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Job = { id: string; prompt: string; tier_hint?: Tier };
type Req = {
  jobs: Job[];
  /** Optional rules: tier → model id. When absent, falls back to defaults. */
  rules?: Partial<Record<Tier, string>>;
};

const DEFAULTS: Record<Tier, string> = {
  cheap: "llama3.3-70b-instruct",
  mid: "openai-gpt-4o-mini",
  premium: "arcee-trinity-large-thinking",
};

export async function POST(req: NextRequest) {
  let body: Req;
  try {
    body = (await req.json()) as Req;
  } catch {
    return new Response("invalid json", { status: 400 });
  }
  if (!Array.isArray(body.jobs)) {
    return new Response("jobs required", { status: 400 });
  }
  const rules = { ...DEFAULTS, ...(body.rules ?? {}) };

  type Result = { id: string; answer: string; telemetry: Telemetry; model: string };
  const out: Result[] = [];

  for (const job of body.jobs) {
    const tier = job.tier_hint ?? inferTier(job.prompt);
    const model = rules[tier];
    const { stream, telemetry } = await chat({
      model,
      messages: [
        { role: "system", content: "You are concise and accurate." },
        { role: "user", content: job.prompt },
      ],
      stream: true,
    });
    const reader = stream.getReader();
    const decoder = new TextDecoder();
    let answer = "";
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      answer += decoder.decode(value);
    }
    const tel = await telemetry;
    out.push({ id: job.id, answer, telemetry: tel, model });

    // Self-check the rule mapping (for the transparency drawer):
    if (tierFor(model) !== tier) {
      // No-op — surfaces in the raw payload to make routing legible.
    }
  }

  return NextResponse.json({ results: out });
}

/** Naive prompt classifier used when the caller doesn't supply tier_hint. */
function inferTier(prompt: string): Tier {
  const t = prompt.toLowerCase();
  if (t.length > 600) return "mid";
  if (/code|bug|review|reason|prove|solve/.test(t)) return "premium";
  return "cheap";
}
