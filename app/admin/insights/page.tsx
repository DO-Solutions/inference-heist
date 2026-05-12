import { LEVELS } from "@/lib/game/levels";

type Insights = {
  persisted: boolean;
  runs_total: number;
  runs_finished: number;
  avg_cost_finished_usd: number;
  level_dropoff: Array<{ level: number; runs: number }>;
  model_picks: Array<{ model: string; calls: number }>;
};

async function fetchInsights(): Promise<Insights> {
  const base = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  try {
    const res = await fetch(`${base}/api/admin/insights`, { cache: "no-store" });
    if (!res.ok) throw new Error(String(res.status));
    return (await res.json()) as Insights;
  } catch {
    return {
      persisted: false,
      runs_total: 0,
      runs_finished: 0,
      avg_cost_finished_usd: 0,
      level_dropoff: [],
      model_picks: [],
    };
  }
}

export const dynamic = "force-dynamic";

export default async function AdminInsightsPage() {
  const data = await fetchInsights();
  const dropoffByLevel = new Map(
    data.level_dropoff.map((d) => [d.level, d.runs])
  );
  const startRuns = dropoffByLevel.get(1) ?? data.runs_total;
  const maxModelCalls = data.model_picks.reduce(
    (m, p) => Math.max(m, p.calls),
    1
  );

  return (
    <main className="flex-1 px-6 py-12 max-w-6xl w-full mx-auto">
      <p className="font-mono text-xs uppercase tracking-[0.22em] text-fg-dim mb-3">
        admin · pmm insights
      </p>
      <h1 className="font-mono text-4xl mb-2">where they drop. what they pick.</h1>
      <p className="text-fg-muted mb-10 max-w-prose">
        live aggregates from the runs and telemetry tables.
      </p>

      {!data.persisted && (
        <div className="font-mono text-xs text-warn border border-warn/40 rounded-sm p-3 mb-8">
          database not configured — admin view is empty.
        </div>
      )}

      <section className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-12">
        <KpiCard label="runs started" value={data.runs_total.toLocaleString()} />
        <KpiCard
          label="runs finished"
          value={data.runs_finished.toLocaleString()}
          sub={
            data.runs_total
              ? `${((data.runs_finished / data.runs_total) * 100).toFixed(1)}% completion`
              : undefined
          }
        />
        <KpiCard
          label="avg cost / finished run"
          value={`$${data.avg_cost_finished_usd.toFixed(4)}`}
        />
      </section>

      <section className="mb-12">
        <h2 className="font-mono text-lg mb-4">level drop-off</h2>
        <div className="space-y-2">
          {LEVELS.map((lv) => {
            const runs = dropoffByLevel.get(lv.number) ?? 0;
            const pct = startRuns ? (runs / startRuns) * 100 : 0;
            return (
              <div key={lv.number} className="flex items-center gap-3">
                <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-fg-dim w-44 truncate">
                  {String(lv.number).padStart(2, "0")} · {lv.codename}
                </span>
                <div className="flex-1 h-2 bg-bg-elevated rounded-sm overflow-hidden">
                  <div
                    className="h-full bg-primary"
                    style={{ width: `${Math.min(100, pct)}%` }}
                  />
                </div>
                <span className="font-mono text-xs text-fg-muted tabular-nums w-20 text-right">
                  {runs} · {pct.toFixed(0)}%
                </span>
              </div>
            );
          })}
        </div>
      </section>

      <section>
        <h2 className="font-mono text-lg mb-4">model picks (top 20)</h2>
        <div className="space-y-2">
          {data.model_picks.length === 0 && (
            <p className="font-mono text-sm text-fg-muted">no telemetry yet.</p>
          )}
          {data.model_picks.map((m) => {
            const pct = (m.calls / maxModelCalls) * 100;
            return (
              <div key={m.model} className="flex items-center gap-3">
                <span className="font-mono text-xs text-fg w-72 truncate">
                  {m.model}
                </span>
                <div className="flex-1 h-2 bg-bg-elevated rounded-sm overflow-hidden">
                  <div
                    className="h-full bg-accent"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="font-mono text-xs text-fg-muted tabular-nums w-16 text-right">
                  {m.calls}
                </span>
              </div>
            );
          })}
        </div>
      </section>
    </main>
  );
}

function KpiCard({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub?: string;
}) {
  return (
    <div className="rounded-sm border border-border bg-bg-panel/50 p-5">
      <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-fg-dim mb-2">
        {label}
      </p>
      <p className="font-mono text-3xl text-fg tabular-nums">{value}</p>
      {sub && (
        <p className="font-mono text-[10px] text-fg-muted mt-1">{sub}</p>
      )}
    </div>
  );
}
