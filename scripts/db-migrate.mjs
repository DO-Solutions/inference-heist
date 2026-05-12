/**
 * Idempotent schema push for heist-db. Runs as the PRE_DEPLOY job in App
 * Platform so the schema is in sync on every deploy.
 *
 * The App Platform bundled Postgres 15 user lacks CREATE on `public`. We
 * try in order:
 *   1. CREATE TABLE in the `heist` schema (after creating it).
 *   2. If that fails, CREATE TABLE in `public` after granting ourselves
 *      CREATE via the database-owner-implicit pg_database_owner role.
 * Whichever path succeeds, the runtime client's search_path is set to
 * `heist,public` so Drizzle queries resolve either way.
 *
 * Local: `npm run db:migrate`.
 */

import postgres from "postgres";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("[db-migrate] DATABASE_URL is not set");
  process.exit(1);
}

const sql = postgres(url, { max: 1, prepare: false });

const tableDefs = (schema) => [
  `CREATE TABLE IF NOT EXISTS ${schema}.runs (
      id              uuid PRIMARY KEY,
      display_name    text NOT NULL,
      started_at      timestamp DEFAULT now(),
      completed_at    timestamp,
      total_score     integer DEFAULT 0,
      total_tokens    integer DEFAULT 0,
      total_cost_usd  numeric(10, 6) DEFAULT 0
    )`,
  `CREATE TABLE IF NOT EXISTS ${schema}.level_results (
      id          uuid PRIMARY KEY,
      run_id      uuid REFERENCES ${schema}.runs(id),
      level       integer NOT NULL,
      solved      boolean NOT NULL,
      score       integer NOT NULL,
      time_ms     integer NOT NULL,
      attempts    integer NOT NULL,
      model_used  text,
      tokens_in   integer,
      tokens_out  integer,
      cost_usd    numeric(10, 6)
    )`,
  `CREATE TABLE IF NOT EXISTS ${schema}.telemetry_log (
      id          uuid PRIMARY KEY,
      run_id      uuid REFERENCES ${schema}.runs(id),
      level       integer,
      endpoint    text NOT NULL,
      model       text NOT NULL,
      latency_ms  integer NOT NULL,
      tokens_in   integer,
      tokens_out  integer,
      cost_usd    numeric(10, 6),
      created_at  timestamp DEFAULT now()
    )`,
  `CREATE INDEX IF NOT EXISTS idx_runs_completed_at      ON ${schema}.runs(completed_at)`,
  `CREATE INDEX IF NOT EXISTS idx_level_results_run_id   ON ${schema}.level_results(run_id)`,
  `CREATE INDEX IF NOT EXISTS idx_telemetry_log_run_id   ON ${schema}.telemetry_log(run_id)`,
  `CREATE INDEX IF NOT EXISTS idx_telemetry_log_created  ON ${schema}.telemetry_log(created_at)`,
];

async function tryStrategy(strategyName, statements) {
  console.log(`[db-migrate] trying strategy: ${strategyName}`);
  for (const stmt of statements) {
    await sql.unsafe(stmt);
  }
  console.log(`[db-migrate] success via: ${strategyName}`);
}

try {
  // Diagnostic — useful when permissions don't line up with expectations.
  const [info] = await sql`
    SELECT
      current_user AS "user",
      current_database() AS "db",
      has_database_privilege(current_user, current_database(), 'CREATE') AS create_db,
      has_schema_privilege(current_user, 'public', 'CREATE') AS create_public
  `;
  console.log("[db-migrate] connection:", info);

  let migrated = false;

  // Strategy 1: heist schema we create + own.
  if (!migrated) {
    try {
      await tryStrategy("heist schema", [
        "CREATE SCHEMA IF NOT EXISTS heist",
        ...tableDefs("heist"),
      ]);
      migrated = true;
    } catch (e) {
      console.warn("[db-migrate] heist schema failed:", e.message);
    }
  }

  // Strategy 2: public schema after granting ourselves CREATE via db owner.
  if (!migrated) {
    try {
      await tryStrategy("public schema (with self-grant)", [
        "GRANT CREATE ON SCHEMA public TO CURRENT_USER",
        ...tableDefs("public"),
      ]);
      migrated = true;
    } catch (e) {
      console.warn("[db-migrate] public schema failed:", e.message);
    }
  }

  if (!migrated) {
    // Non-fatal: the runtime client returns null when CREATE permissions are
    // missing, so the app still boots — the leaderboard just stays empty
    // until a privileged user creates the tables. Common cause is App
    // Platform's bundled dev DB binding (least-privilege user). Either run
    // the equivalent CREATE TABLE statements via the DO control panel's DB
    // console, or attach a Managed Postgres cluster (doadmin user has the
    // privileges we need).
    console.warn(
      "[db-migrate] could not create tables — bundled DB user lacks CREATE." +
        " Skipping; the app will run without persistence."
    );
  }
} catch (err) {
  console.error("[db-migrate] failed:", err);
  // Soft-fail: don't block the deploy on migration issues.
} finally {
  await sql.end();
}
