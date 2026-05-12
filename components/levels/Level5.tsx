"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ModelPicker } from "@/components/shared/ModelPicker";
import type { CatalogModel } from "@/lib/inference/models";
import { useRun } from "@/lib/game/store";
import { validatePasscode } from "@/lib/game/levels/level5";
import type { Telemetry } from "@/lib/inference/types";
import { cn } from "@/lib/utils/cn";

interface KbChunk {
  file: string;
  title: string;
  score: number;
  text: string;
}

interface KbResponse {
  answer: string;
  chunks: KbChunk[];
  retrievalTelemetry: Telemetry;
  synthesisTelemetry: Telemetry;
  synthesisPrompt: string;
}

interface QueryEntry {
  query: string;
  result?: KbResponse;
  error?: string;
}

interface Props {
  catalog: CatalogModel[];
  onComplete: (summary: {
    solved: boolean;
    attempts: number;
    queries: number;
    tokens: number;
    cost: number;
    synthesisModel: string;
  }) => void;
}

export function Level5({ catalog, onComplete }: Props) {
  const recordCall = useRun((s) => s.recordCall);
  const [synthModel, setSynthModel] = useState("llama3.3-70b-instruct");
  const [embeddingModel, setEmbeddingModel] = useState("gte-large-en-v1.5");
  const [query, setQuery] = useState("");
  const [passcode, setPasscode] = useState("");
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState<QueryEntry[]>([]);
  const [tokens, setTokens] = useState(0);
  const [cost, setCost] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const [solved, setSolved] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  async function ask() {
    if (busy || !query.trim()) return;
    setBusy(true);
    const q = query.trim();
    setHistory((h) => [...h, { query: q }]);
    setQuery("");
    try {
      const res = await fetch("/api/inference/kb", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: q,
          synthesis_model: synthModel,
          embedding_model: embeddingModel,
        }),
      });
      if (!res.ok) throw new Error(`kb route failed: ${res.status}`);
      const data = (await res.json()) as KbResponse;
      recordCall({ ...data.retrievalTelemetry, level: 5 });
      recordCall({ ...data.synthesisTelemetry, level: 5 });
      const callTokens =
        data.retrievalTelemetry.tokens_in +
        data.retrievalTelemetry.tokens_out +
        data.synthesisTelemetry.tokens_in +
        data.synthesisTelemetry.tokens_out;
      const callCost =
        data.retrievalTelemetry.cost_usd + data.synthesisTelemetry.cost_usd;
      setTokens((t) => t + callTokens);
      setCost((c) => c + callCost);
      setHistory((h) =>
        h.map((entry, i) =>
          i === h.length - 1 ? { ...entry, result: data } : entry
        )
      );
    } catch (e) {
      setHistory((h) =>
        h.map((entry, i) =>
          i === h.length - 1
            ? { ...entry, error: e instanceof Error ? e.message : String(e) }
            : entry
        )
      );
    } finally {
      setBusy(false);
    }
  }

  function submit() {
    setAttempts((n) => n + 1);
    if (validatePasscode(passcode)) {
      setSolved(true);
      setFeedback(null);
    } else {
      setFeedback("rejected. that's not it.");
    }
  }

  function proceed() {
    onComplete({
      solved,
      attempts,
      queries: history.length,
      tokens,
      cost,
      synthesisModel: synthModel,
    });
  }

  return (
    <div className="flex flex-1 min-h-0">
      <section className="flex-1 flex flex-col border-r border-border">
        <header className="px-6 py-4 border-b border-border bg-bg-panel/40">
          <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-fg-dim mb-1">
            archive query
          </p>
          <h2 className="font-mono text-xl">interrogate the knowledge base.</h2>
        </header>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {history.length === 0 && (
            <div className="font-mono text-sm text-fg-muted max-w-prose leading-relaxed">
              the file list is sealed — ask in natural language. a 5-digit
              passcode is buried somewhere in here, in a paragraph about an
              unrelated contractor.
            </div>
          )}
          {history.map((entry, i) => (
            <QueryCard key={i} entry={entry} />
          ))}
        </div>

        <div className="border-t border-border bg-bg-panel/60 p-4 space-y-3">
          <div className="flex gap-2 flex-wrap">
            <ModelPicker
              catalog={catalog}
              value={synthModel}
              onChange={setSynthModel}
              filterModalities={["chat"]}
            />
            <ModelPicker
              catalog={catalog}
              value={embeddingModel}
              onChange={setEmbeddingModel}
              filterModalities={["embed"]}
            />
          </div>
          <div className="flex gap-2">
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && ask()}
              disabled={busy || solved}
              placeholder="ask about contractors, override cards, schedules…"
            />
            <Button onClick={ask} disabled={busy || !query.trim()}>
              {busy ? "…retrieving" : "query"}
            </Button>
          </div>
          <p className="font-mono text-[10px] text-fg-dim">
            queries {history.length} · {tokens.toLocaleString()} tok · $
            {cost.toFixed(4)}
          </p>
        </div>
      </section>

      <aside className="w-[360px] shrink-0 flex flex-col">
        <header className="px-6 py-4 border-b border-border bg-bg-panel/40">
          <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-fg-dim mb-1">
            passcode
          </p>
          <h2 className="font-mono text-xl">when you have it.</h2>
        </header>
        <div className="flex-1 p-6 space-y-4">
          <p className="font-mono text-sm text-fg-muted leading-relaxed">
            format: <span className="text-accent">XXXXXX-N-XXXXX</span>. case
            insensitive.
          </p>
          <Input
            value={passcode}
            onChange={(e) => setPasscode(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && submit()}
            disabled={solved}
            placeholder="enter passcode"
          />
          {feedback && (
            <p className="font-mono text-xs text-danger">{feedback}</p>
          )}
          {solved && (
            <p className="font-mono text-xs text-accent">
              accepted. the archive is opened.
            </p>
          )}
          <div className="flex gap-2">
            {!solved && (
              <Button onClick={submit} disabled={!passcode.trim()}>
                submit
              </Button>
            )}
            {solved && (
              <Button onClick={proceed} variant="accent">
                proceed →
              </Button>
            )}
          </div>
          <p className="font-mono text-[10px] text-fg-dim mt-6">
            attempts {attempts}
          </p>
        </div>
      </aside>
    </div>
  );
}

function QueryCard({ entry }: { entry: QueryEntry }) {
  return (
    <article className="space-y-3">
      <div className="flex">
        <div className="max-w-[80%] ml-auto px-4 py-2 rounded-sm border border-primary/40 bg-primary/10">
          <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-fg-dim mb-1">
            you
          </p>
          <p className="font-mono text-sm text-fg">{entry.query}</p>
        </div>
      </div>
      {entry.error && (
        <div className="font-mono text-xs text-danger border border-danger/40 rounded-sm p-3">
          {entry.error}
        </div>
      )}
      {entry.result && (
        <div className="rounded-sm border border-border bg-bg-elevated">
          <div className="px-4 py-3 border-b border-border">
            <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-fg-dim mb-1">
              archive
            </p>
            <p className="font-mono text-sm text-fg whitespace-pre-wrap">
              {entry.result.answer}
            </p>
          </div>
          <details className="px-4 py-3">
            <summary className="font-mono text-[10px] uppercase tracking-[0.22em] text-fg-dim cursor-pointer hover:text-fg-muted">
              retrieved chunks ({entry.result.chunks.length})
            </summary>
            <ul className="mt-2 space-y-2">
              {entry.result.chunks.map((c, i) => (
                <li
                  key={i}
                  className={cn(
                    "border border-border rounded-sm px-3 py-2 bg-bg/60"
                  )}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-mono text-[10px] text-fg-muted">
                      {c.file}
                    </span>
                    <span className="font-mono text-[10px] text-fg-dim tabular-nums">
                      score {c.score.toFixed(2)}
                    </span>
                  </div>
                  <p className="font-mono text-xs text-fg-muted whitespace-pre-wrap leading-relaxed">
                    {c.text}
                  </p>
                </li>
              ))}
            </ul>
          </details>
        </div>
      )}
    </article>
  );
}
