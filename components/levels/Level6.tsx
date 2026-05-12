"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ModelPicker } from "@/components/shared/ModelPicker";
import {
  LEVEL6_JOBS,
  scoreRouting,
  tierFor,
  type Job,
} from "@/lib/game/levels/level6";
import type { CatalogModel } from "@/lib/inference/models";
import { useRun } from "@/lib/game/store";
import { readSse } from "@/lib/inference/sse";
import type { Telemetry } from "@/lib/inference/types";
import { cn } from "@/lib/utils/cn";

interface Props {
  catalog: CatalogModel[];
  onComplete: (summary: {
    solved: boolean;
    attempts: number;
    correct: number;
    tokens: number;
    cost: number;
    routing: Record<string, string>;
  }) => void;
}

interface JobResult {
  answer: string;
  modelUsed: string;
  cost: number;
}

export function Level6({ catalog, onComplete }: Props) {
  const recordCall = useRun((s) => s.recordCall);
  const [routing, setRouting] = useState<Record<string, string>>({
    translate: "llama3.3-70b-instruct",
    summarize: "openai-gpt-4o-mini",
    "code-review": "arcee-trinity-large-thinking",
  });
  const [results, setResults] = useState<Record<string, JobResult>>({});
  const [running, setRunning] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [tokens, setTokens] = useState(0);
  const [cost, setCost] = useState(0);
  const [attempts, setAttempts] = useState(0);

  async function run() {
    setRunning(true);
    setAttempts((n) => n + 1);
    setResults({});
    try {
      for (const job of LEVEL6_JOBS) {
        const model = routing[job.id];
        const res = await fetch("/api/inference/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            model,
            messages: [
              { role: "system", content: "You are concise and accurate." },
              { role: "user", content: job.prompt },
            ],
          }),
        });
        if (!res.ok) throw new Error(`${job.id}: ${res.status}`);

        let answer = "";
        let tel: Telemetry | null = null;
        for await (const ev of readSse(res)) {
          if (ev.type === "delta") answer += ev.data;
          else if (ev.type === "telemetry") tel = JSON.parse(ev.data) as Telemetry;
        }
        if (tel) {
          recordCall({ ...tel, level: 6 });
          setTokens((n) => n + tel!.tokens_in + tel!.tokens_out);
          setCost((n) => n + tel!.cost_usd);
        }
        setResults((r) => ({
          ...r,
          [job.id]: {
            answer,
            modelUsed: model,
            cost: tel?.cost_usd ?? 0,
          },
        }));
      }
      setSubmitted(true);
    } catch (e) {
      console.error(e);
    } finally {
      setRunning(false);
    }
  }

  const { correct, total } = scoreRouting(LEVEL6_JOBS, routing);
  const passed = correct >= 2; // at least 2/3 routed efficiently
  const completedAll = LEVEL6_JOBS.every((j) => results[j.id]);

  return (
    <div className="flex flex-1 min-h-0">
      <section className="flex-1 flex flex-col">
        <header className="px-6 py-4 border-b border-border bg-bg-panel/40">
          <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-fg-dim mb-1">
            switchboard
          </p>
          <h2 className="font-mono text-xl">
            route three jobs. cheap when you can, premium when you must.
          </h2>
        </header>

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {LEVEL6_JOBS.map((j) => (
            <JobCard
              key={j.id}
              job={j}
              catalog={catalog}
              model={routing[j.id]}
              onModel={(m) => setRouting((r) => ({ ...r, [j.id]: m }))}
              result={results[j.id]}
              evaluated={submitted}
            />
          ))}
        </div>

        <div className="border-t border-border bg-bg-panel/60 p-4 flex items-center justify-between">
          <span className="font-mono text-[10px] text-fg-dim">
            attempts {attempts} · {tokens.toLocaleString()} tok · ${cost.toFixed(4)}
            {submitted && (
              <span className="ml-3 text-fg-muted">
                routing score{" "}
                <span className={passed ? "text-accent" : "text-warn"}>
                  {correct}/{total}
                </span>
              </span>
            )}
          </span>
          {passed && completedAll ? (
            <Button
              onClick={() =>
                onComplete({
                  solved: true,
                  attempts,
                  correct,
                  tokens,
                  cost,
                  routing,
                })
              }
              variant="accent"
            >
              proceed →
            </Button>
          ) : (
            <Button onClick={run} disabled={running}>
              {running ? "…running jobs" : "execute routing"}
            </Button>
          )}
        </div>
      </section>
    </div>
  );
}

function JobCard({
  job,
  catalog,
  model,
  onModel,
  result,
  evaluated,
}: {
  job: Job;
  catalog: CatalogModel[];
  model: string;
  onModel: (m: string) => void;
  result?: JobResult;
  evaluated: boolean;
}) {
  const tier = tierFor(model);
  const tierOk = tier === job.ideal_tier;
  return (
    <article className="border border-border rounded-sm bg-bg-panel/40 p-4 space-y-3">
      <header className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-fg-dim">
            {job.difficulty} · ideal tier {job.ideal_tier}
          </p>
          <h3 className="font-mono text-lg">{job.label}</h3>
        </div>
        <ModelPicker
          catalog={catalog}
          value={model}
          onChange={onModel}
          filterModalities={["chat"]}
        />
      </header>

      <pre className="font-mono text-xs text-fg-muted bg-bg border border-border rounded-sm p-3 whitespace-pre-wrap leading-relaxed max-h-40 overflow-y-auto">
        {job.prompt}
      </pre>

      {evaluated && (
        <div
          className={cn(
            "font-mono text-[10px] uppercase tracking-[0.22em] px-2 py-1 rounded-sm inline-block",
            tierOk
              ? "text-accent bg-accent/10"
              : "text-warn bg-warn/10"
          )}
        >
          {tierOk
            ? "efficient routing"
            : `over/underpowered (chose ${tier}, ideal ${job.ideal_tier})`}
        </div>
      )}

      {result && (
        <details open className="border-t border-border pt-2">
          <summary className="font-mono text-[10px] uppercase tracking-[0.22em] text-fg-dim cursor-pointer">
            output · {result.modelUsed} · ${result.cost.toFixed(6)}
          </summary>
          <p className="font-mono text-xs text-fg leading-relaxed mt-2 whitespace-pre-wrap">
            {result.answer}
          </p>
        </details>
      )}
    </article>
  );
}
