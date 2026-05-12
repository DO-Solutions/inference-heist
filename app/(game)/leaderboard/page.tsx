import Image from "next/image";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { db, schema } from "@/lib/db/client";
import { desc, eq } from "drizzle-orm";

type Entry = {
  runId: string;
  displayName: string;
  totalScore: number;
  totalCostUsd: number;
  modelsUsed: string[];
  completedAtMs: number | null;
};

async function fetchLeaderboard(): Promise<{
  entries: Entry[];
  persisted: boolean;
}> {
  // Server Component → call the DB directly; no HTTP roundtrip (which would
  // get blocked by the password-gate middleware anyway, and round-tripping
  // your own API from a Server Component is wasteful regardless).
  const conn = db();
  if (!conn) return { entries: [], persisted: false };
  try {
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
          new Set(
            lvs.map((l) => l.model_used).filter((m): m is string => !!m)
          )
        );
        return {
          runId: r.id,
          displayName: r.display_name,
          totalScore: r.total_score ?? 0,
          totalCostUsd: Number(r.total_cost_usd ?? 0),
          modelsUsed,
          completedAtMs: r.completed_at
            ? new Date(r.completed_at).getTime()
            : null,
        };
      })
    );
    return { entries, persisted: true };
  } catch (err) {
    // Most common cause: tables don't exist because the migration couldn't
    // run (App Platform's bundled dev DB binding ships a least-privilege
    // user). Treat as not-yet-configured rather than a 500.
    console.warn("[leaderboard] query failed:", err);
    return { entries: [], persisted: false };
  }
}

export const dynamic = "force-dynamic";

export default async function LeaderboardPage() {
  const { entries, persisted } = await fetchLeaderboard();
  return (
    <main className="relative flex-1">
      <div className="absolute inset-0 dot-grid pointer-events-none" aria-hidden />
      <header className="relative z-10 max-w-5xl w-full mx-auto px-6 pt-8">
        <Link href="/" aria-label="DigitalOcean">
          <Image
            src="/brand/digitalocean-logo.svg"
            alt="DigitalOcean"
            width={140}
            height={24}
            priority
            className="h-6 w-auto opacity-90"
          />
        </Link>
      </header>
      <div className="relative z-10 max-w-5xl w-full mx-auto px-6 py-10">
        <p className="text-xs uppercase tracking-[0.32em] text-fg-muted mb-3">
          Leaderboard
        </p>
        <h1 className="text-5xl font-medium tracking-tight mb-2">
          Top 50 runs.
        </h1>
        <p className="text-fg-muted mb-10 max-w-prose">
          Sorted by total score. Cost is the &ldquo;elegance flex&rdquo; — lower
          is better.
        </p>

        {!persisted && (
          <div className="text-sm text-warn border border-warn/40 rounded-2xl px-4 py-3 mb-8 max-w-prose">
            Persistence isn&rsquo;t configured. Attach a Managed Postgres
            cluster (or create the tables manually via the DO control panel
            database console) — see the README&rsquo;s &ldquo;Going live&rdquo;
            section.
          </div>
        )}

        {entries.length > 0 ? (
          <div className="rounded-2xl border border-border bg-bg-panel/40 overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-bg-panel">
                <tr className="text-left text-[10px] uppercase tracking-[0.22em] text-fg-muted border-b border-border">
                  <th className="py-3 pl-5 pr-4 w-16">Rank</th>
                  <th className="py-3 pr-4">Operative</th>
                  <th className="py-3 pr-4 text-right">Score</th>
                  <th className="py-3 pr-4 text-right">Cost</th>
                  <th className="py-3 pr-5 hidden md:table-cell">Models</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((e, i) => (
                  <tr
                    key={e.runId}
                    className="border-b border-border last:border-b-0 hover:bg-bg-elevated/40 transition-colors"
                  >
                    <td className="py-3 pl-5 pr-4 font-mono text-xs text-fg-muted tabular-nums">
                      {String(i + 1).padStart(2, "0")}
                    </td>
                    <td className="py-3 pr-4 text-fg">{e.displayName}</td>
                    <td className="py-3 pr-4 text-right font-mono text-primary tabular-nums">
                      {e.totalScore.toLocaleString()}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono text-fg-muted tabular-nums">
                      ${e.totalCostUsd.toFixed(4)}
                    </td>
                    <td className="py-3 pr-5 hidden md:table-cell font-mono text-xs text-fg-dim truncate max-w-[280px]">
                      {e.modelsUsed.join(" · ")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-fg-muted">No runs yet. Be the first.</p>
        )}

        <div className="mt-10">
          <Button asChild variant="outline">
            <Link href="/">Back</Link>
          </Button>
        </div>
      </div>
    </main>
  );
}
