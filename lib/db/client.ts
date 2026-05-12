/**
 * Drizzle client (lazy, optional). Returns null when DATABASE_URL is unset so
 * the rest of the app can run without Postgres. Routes that need persistence
 * should check `db()` and gracefully no-op when null.
 */

import { drizzle, PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

type DB = PostgresJsDatabase<typeof schema>;

let _db: DB | null = null;
let _attempted = false;

export function db(): DB | null {
  if (_db) return _db;
  if (_attempted) return null;
  _attempted = true;
  const url = process.env.DATABASE_URL;
  if (!url) {
    if (process.env.NODE_ENV !== "production") {
      console.warn(
        "[db] DATABASE_URL unset — running without persistence. Leaderboard will be empty."
      );
    }
    return null;
  }
  try {
    // Tables live in the `heist` schema (see scripts/db-migrate.mjs) because
    // Postgres 15+ revokes CREATE on public from the default app-platform
    // user. Putting heist first in search_path lets Drizzle queries (which
    // emit unqualified table names) resolve correctly.
    const client = postgres(url, {
      max: 5,
      prepare: false,
      connection: { search_path: "heist,public" },
    });
    _db = drizzle(client, { schema });
    return _db;
  } catch (e) {
    console.warn("[db] failed to connect:", e);
    return null;
  }
}

export { schema };
