/**
 * Drizzle schema (spec §7). Three tables: runs (one row per game), level_results
 * (one row per level cleared), telemetry_log (one row per inference call).
 *
 * Privacy: prompts and response bodies are NEVER stored in telemetry_log. We
 * only persist the structural metadata. Set LOG_PAYLOADS=1 in dev to add a
 * separate jsonb column if you need it locally.
 */

import {
  boolean,
  integer,
  numeric,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

export const runs = pgTable("runs", {
  id: uuid("id").primaryKey(),
  display_name: text("display_name").notNull(),
  started_at: timestamp("started_at").defaultNow(),
  completed_at: timestamp("completed_at"),
  total_score: integer("total_score").default(0),
  total_tokens: integer("total_tokens").default(0),
  total_cost_usd: numeric("total_cost_usd", { precision: 10, scale: 6 }).default("0"),
});

export const level_results = pgTable("level_results", {
  id: uuid("id").primaryKey(),
  run_id: uuid("run_id").references(() => runs.id),
  level: integer("level").notNull(),
  solved: boolean("solved").notNull(),
  score: integer("score").notNull(),
  time_ms: integer("time_ms").notNull(),
  attempts: integer("attempts").notNull(),
  model_used: text("model_used"),
  tokens_in: integer("tokens_in"),
  tokens_out: integer("tokens_out"),
  cost_usd: numeric("cost_usd", { precision: 10, scale: 6 }),
});

export const telemetry_log = pgTable("telemetry_log", {
  id: uuid("id").primaryKey(),
  run_id: uuid("run_id").references(() => runs.id),
  level: integer("level"),
  endpoint: text("endpoint").notNull(),
  model: text("model").notNull(),
  latency_ms: integer("latency_ms").notNull(),
  tokens_in: integer("tokens_in"),
  tokens_out: integer("tokens_out"),
  cost_usd: numeric("cost_usd", { precision: 10, scale: 6 }),
  created_at: timestamp("created_at").defaultNow(),
});
