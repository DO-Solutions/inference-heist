/**
 * Admin insights data (spec §12). Aggregates over runs / level_results /
 * telemetry_log to surface:
 *   - level drop-off (% who reached level N)
 *   - model popularity (which models players pick most)
 *   - avg cost per finished run
 *
 * Returns empty stats when DATABASE_URL is unset.
 */

import { NextResponse } from "next/server";
import { db, schema } from "@/lib/db/client";
import { count, isNotNull, sql } from "drizzle-orm";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const conn = db();
  if (!conn) {
    return NextResponse.json({
      persisted: false,
      runs_total: 0,
      runs_finished: 0,
      avg_cost_finished_usd: 0,
      level_dropoff: [],
      model_picks: [],
    });
  }

  const [{ total }] = await conn
    .select({ total: count() })
    .from(schema.runs);

  const [{ finished, avgCost }] = await conn
    .select({
      finished: count(),
      avgCost: sql<number>`avg(${schema.runs.total_cost_usd})`,
    })
    .from(schema.runs)
    .where(isNotNull(schema.runs.completed_at));

  // Drop-off: count distinct runs that have a level_results row for each level.
  const dropoffRows = await conn
    .select({
      level: schema.level_results.level,
      runs: sql<number>`count(distinct ${schema.level_results.run_id})`,
    })
    .from(schema.level_results)
    .groupBy(schema.level_results.level);

  // Model picks across the telemetry log.
  const modelRows = await conn
    .select({
      model: schema.telemetry_log.model,
      calls: count(),
    })
    .from(schema.telemetry_log)
    .groupBy(schema.telemetry_log.model)
    .orderBy(sql`count(*) desc`)
    .limit(20);

  return NextResponse.json({
    persisted: true,
    runs_total: Number(total),
    runs_finished: Number(finished),
    avg_cost_finished_usd: Number(avgCost ?? 0),
    level_dropoff: dropoffRows
      .map((r) => ({ level: r.level, runs: Number(r.runs) }))
      .sort((a, b) => a.level - b.level),
    model_picks: modelRows.map((r) => ({
      model: r.model,
      calls: Number(r.calls),
    })),
  });
}
