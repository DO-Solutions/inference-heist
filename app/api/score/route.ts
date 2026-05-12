/**
 * Score submit (spec §14 step 9). Called at the end of a run with the full
 * RunState; writes runs, level_results, and telemetry_log rows.
 *
 * When DATABASE_URL is unset, returns 200 with a "persisted=false" flag so the
 * UI flow continues — leaderboard just stays empty for that run.
 */

import { NextRequest, NextResponse } from "next/server";
import { db, schema } from "@/lib/db/client";
import type { TelemetryEntry } from "@/lib/inference/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type SubmitBody = {
  runId: string;
  displayName: string;
  startedAtMs: number;
  totalScore: number;
  totalTokens: number;
  totalCostUsd: number;
  apiCallLog: TelemetryEntry[];
  levelResults: Record<
    string,
    {
      level: number;
      solved: boolean;
      score: number;
      time_ms: number;
      attempts: number;
      modelUsed?: string;
      tokens_spent: number;
      cost_usd: number;
    }
  >;
};

function uuid(): string {
  return crypto.randomUUID();
}

export async function POST(req: NextRequest) {
  let body: SubmitBody;
  try {
    body = (await req.json()) as SubmitBody;
  } catch {
    return new Response("invalid json", { status: 400 });
  }

  const conn = db();
  if (!conn) {
    return NextResponse.json({ persisted: false, reason: "no database" });
  }

  const startedAt = new Date(body.startedAtMs);

  await conn
    .insert(schema.runs)
    .values({
      id: body.runId,
      display_name: body.displayName,
      started_at: startedAt,
      completed_at: new Date(),
      total_score: body.totalScore,
      total_tokens: body.totalTokens,
      total_cost_usd: body.totalCostUsd.toFixed(6),
    })
    .onConflictDoUpdate({
      target: schema.runs.id,
      set: {
        completed_at: new Date(),
        total_score: body.totalScore,
        total_tokens: body.totalTokens,
        total_cost_usd: body.totalCostUsd.toFixed(6),
      },
    });

  const lvRows = Object.values(body.levelResults).map((lv) => ({
    id: uuid(),
    run_id: body.runId,
    level: lv.level,
    solved: lv.solved,
    score: lv.score,
    time_ms: lv.time_ms,
    attempts: lv.attempts,
    model_used: lv.modelUsed ?? null,
    tokens_in: lv.tokens_spent,
    tokens_out: 0,
    cost_usd: lv.cost_usd.toFixed(6),
  }));
  if (lvRows.length) {
    await conn.insert(schema.level_results).values(lvRows);
  }

  const telRows = body.apiCallLog.map((c) => ({
    id: uuid(),
    run_id: body.runId,
    level: c.level,
    endpoint: c.endpoint,
    model: c.model,
    latency_ms: c.latency_ms,
    tokens_in: c.tokens_in,
    tokens_out: c.tokens_out,
    cost_usd: c.cost_usd.toFixed(6),
  }));
  if (telRows.length) {
    await conn.insert(schema.telemetry_log).values(telRows);
  }

  return NextResponse.json({ persisted: true, runId: body.runId });
}
