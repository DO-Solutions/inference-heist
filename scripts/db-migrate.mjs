/**
 * Idempotent schema push for heist-db. Runs as the PRE_DEPLOY job in App
 * Platform (see jobs: in app.yaml) so the schema is in sync on every deploy.
 * Plain JS / .mjs so it runs with `node` directly — no tsx/build step.
 *
 * Tables live in a `heist` schema rather than `public` because Postgres 15+
 * revokes CREATE on `public` from the default app-platform user. The runtime
 * client sets search_path = heist,public so Drizzle queries (which don't
 * prefix table names) still resolve.
 *
 * Local: `npm run db:migrate`. To change the schema: update lib/db/schema.ts,
 * mirror the change in the SQL below, deploy.
 */

import postgres from "postgres";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("[db-migrate] DATABASE_URL is not set");
  process.exit(1);
}

const sql = postgres(url, { max: 1, prepare: false });

try {
  await sql.unsafe(`
    CREATE SCHEMA IF NOT EXISTS heist;

    CREATE TABLE IF NOT EXISTS heist.runs (
      id              uuid PRIMARY KEY,
      display_name    text NOT NULL,
      started_at      timestamp DEFAULT now(),
      completed_at    timestamp,
      total_score     integer DEFAULT 0,
      total_tokens    integer DEFAULT 0,
      total_cost_usd  numeric(10, 6) DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS heist.level_results (
      id          uuid PRIMARY KEY,
      run_id      uuid REFERENCES heist.runs(id),
      level       integer NOT NULL,
      solved      boolean NOT NULL,
      score       integer NOT NULL,
      time_ms     integer NOT NULL,
      attempts    integer NOT NULL,
      model_used  text,
      tokens_in   integer,
      tokens_out  integer,
      cost_usd    numeric(10, 6)
    );

    CREATE TABLE IF NOT EXISTS heist.telemetry_log (
      id          uuid PRIMARY KEY,
      run_id      uuid REFERENCES heist.runs(id),
      level       integer,
      endpoint    text NOT NULL,
      model       text NOT NULL,
      latency_ms  integer NOT NULL,
      tokens_in   integer,
      tokens_out  integer,
      cost_usd    numeric(10, 6),
      created_at  timestamp DEFAULT now()
    );

    CREATE INDEX IF NOT EXISTS idx_runs_completed_at      ON heist.runs(completed_at);
    CREATE INDEX IF NOT EXISTS idx_level_results_run_id   ON heist.level_results(run_id);
    CREATE INDEX IF NOT EXISTS idx_telemetry_log_run_id   ON heist.telemetry_log(run_id);
    CREATE INDEX IF NOT EXISTS idx_telemetry_log_created  ON heist.telemetry_log(created_at);
  `);
  console.log("[db-migrate] schema applied");
} catch (err) {
  console.error("[db-migrate] failed:", err);
  process.exitCode = 1;
} finally {
  await sql.end();
}
