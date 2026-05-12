/**
 * Top 50 runs (spec §10.4). Reads from runs + level_results to surface display
 * name, score, total cost, and the list of models used. Empty array when
 * DATABASE_URL is unset.
 */

import { NextResponse } from "next/server";
import { db, schema } from "@/lib/db/client";
import { desc, eq } from "drizzle-orm";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const conn = db();
  if (!conn) {
    return NextResponse.json({ entries: [], persisted: false });
  }

  const runs = await conn
    .select()
    .from(schema.runs)
    .orderBy(desc(schema.runs.total_score))
    .limit(50);

  const entries = await Promise.all(
    runs.map(async (r) => {
      const lvs = await conn
        .select({ model_used: schema.level_results.model_used })
        .from(schema.level_results)
        .where(eq(schema.level_results.run_id, r.id));
      const modelsUsed = Array.from(
        new Set(lvs.map((l) => l.model_used).filter((m): m is string => !!m))
      );
      return {
        runId: r.id,
        displayName: r.display_name,
        totalScore: r.total_score ?? 0,
        totalCostUsd: Number(r.total_cost_usd ?? 0),
        modelsUsed,
        completedAtMs: r.completed_at ? new Date(r.completed_at).getTime() : null,
      };
    })
  );

  return NextResponse.json({ entries, persisted: true });
}
