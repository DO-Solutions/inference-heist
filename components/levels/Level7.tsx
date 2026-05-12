"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ModelPicker } from "@/components/shared/ModelPicker";
import {
  LEVEL7_CONSTRAINTS,
  LEVEL7_SYSTEM_PROMPT,
  LEVEL7_USER_PROMPT,
  extractAnswer,
  failingConstraint,
  isCorrectAnswer,
} from "@/lib/game/levels/level7";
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
    tokens: number;
    cost: number;
    modelUsed: string;
  }) => void;
}

export function Level7({ catalog, onComplete }: Props) {
  const recordCall = useRun((s) => s.recordCall);
  const [model, setModel] = useState("arcee-trinity-large-thinking");
  const [reasoning, setReasoning] = useState("");
  const [answer, setAnswer] = useState("");
  const [manualAnswer, setManualAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  const [attempts, setAttempts] = useState(0);
  const [tokens, setTokens] = useState(0);
  const [cost, setCost] = useState(0);
  const [solved, setSolved] = useState(false);
  const [crackedCode, setCrackedCode] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [thinkingSinceMs, setThinkingSinceMs] = useState<number | null>(null);

  async function run() {
    if (busy) return;
    setBusy(true);
    setReasoning("");
    setAnswer("");
    setThinkingSinceMs(Date.now());
    try {
      const res = await fetch("/api/inference/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          messages: [
            { role: "system", content: LEVEL7_SYSTEM_PROMPT },
            { role: "user", content: LEVEL7_USER_PROMPT },
          ],
          temperature: 0,
        }),
      });
      if (!res.ok) throw new Error(`chat: ${res.status}`);
      let acc = "";
      let tel: Telemetry | null = null;
      for await (const ev of readSse(res)) {
        if (ev.type === "delta") {
          acc += ev.data;
          setReasoning(acc);
        } else if (ev.type === "telemetry") {
          tel = JSON.parse(ev.data) as Telemetry;
        }
      }
      if (tel) {
        recordCall({ ...tel, level: 7 });
        setTokens((n) => n + tel!.tokens_in + tel!.tokens_out);
        setCost((n) => n + tel!.cost_usd);
      }
      const a = extractAnswer(acc);
      if (a) {
        setAnswer(a);
        // Auto-fill the manual input so the player can lock in with one click
        // (or edit it if they think the model got it wrong).
        setManualAnswer(a);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setBusy(false);
      setThinkingSinceMs(null);
    }
  }

  function submit(input: string) {
    if (!input.trim()) return;
    setAttempts((n) => n + 1);
    if (isCorrectAnswer(input)) {
      setSolved(true);
      setCrackedCode(input.trim());
      setFeedback(null);
    } else {
      const fail = failingConstraint(input);
      setFeedback(
        fail
          ? `rejected — constraint ${fail.index || "0"} fails: ${fail.reason}.`
          : "rejected. the lock doesn't budge."
      );
    }
  }

  return (
    <div className="flex flex-1 min-h-0">
      <section className="w-1/2 flex flex-col border-r border-border">
        <header className="px-6 py-4 border-b border-border bg-bg-panel/40 flex items-center justify-between">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-fg-dim mb-1">
              the vault — constraints
            </p>
            <h2 className="font-mono text-xl">5 clues. 1 code. no guessing.</h2>
          </div>
          <ModelPicker
            catalog={catalog}
            value={model}
            onChange={setModel}
            filterModalities={["chat", "reasoning"]}
          />
        </header>

        <div className="flex-1 overflow-y-auto p-6 space-y-3">
          {LEVEL7_CONSTRAINTS.map((c, i) => (
            <p
              key={i}
              className="font-mono text-sm text-fg leading-relaxed border-l-2 border-primary/50 pl-3"
            >
              <span className="font-mono text-[10px] text-fg-dim mr-2 tabular-nums">
                {String(i + 1).padStart(2, "0")}
              </span>
              {c}
            </p>
          ))}
          <p className="font-mono text-[10px] text-fg-dim italic mt-4">
            pick a reasoning model. non-reasoning models often fumble these.
          </p>
        </div>

        <div className="border-t border-border bg-bg-panel/60 p-4 space-y-2">
          <Button onClick={run} disabled={busy} size="lg" className="w-full">
            {busy ? "…thinking" : "ask the model to solve it"}
          </Button>
          {/* When the model proposes an answer that doesn't satisfy the
              constraints, surface exactly which constraint fails so the
              player understands "the model got it wrong, not me". */}
          {answer && !isCorrectAnswer(answer) && (
            <div className="rounded-2xl border border-warn/40 bg-warn/5 p-3 space-y-1">
              <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-warn">
                heads up · the model proposed{" "}
                <span className="text-fg">{answer}</span>, but it&rsquo;s wrong
              </p>
              <p className="font-mono text-xs text-fg-muted leading-relaxed">
                {(() => {
                  const f = failingConstraint(answer);
                  if (!f) return null;
                  return `constraint ${f.index} fails: ${f.reason}.`;
                })()}
                {" "}
                {model.toLowerCase().includes("4o") ||
                model.toLowerCase().includes("gpt") &&
                  !/(o1|o3|reasoning|thinking|trinity|r1)/.test(
                    model.toLowerCase()
                  )
                  ? "try switching to a reasoning model (arcee-trinity-large-thinking, deepseek-r1-distill-llama-70b, openai-o3-mini)."
                  : "try a different reasoning model, or edit the code manually."}
              </p>
            </div>
          )}
          <div className="flex gap-2">
            <Input
              value={manualAnswer}
              onChange={(e) => setManualAnswer(e.target.value)}
              placeholder="or enter the 5-digit code yourself"
              maxLength={5}
              disabled={solved}
            />
            {!solved && (
              <Button onClick={() => submit(manualAnswer)} disabled={manualAnswer.length !== 5}>
                lock in
              </Button>
            )}
            {solved && (
              <Button
                variant="accent"
                onClick={() =>
                  onComplete({
                    solved,
                    attempts,
                    tokens,
                    cost,
                    modelUsed: model,
                  })
                }
              >
                proceed →
              </Button>
            )}
          </div>
          {feedback && <p className="font-mono text-xs text-danger">{feedback}</p>}
          {/* Escape hatch: once the player has either asked the model or
              made at least one manual attempt, let them proceed even
              without solving. Scored as unsolved (0 for this level) but the
              run continues. This is a learning demo — getting stuck on one
              puzzle shouldn't end the run. */}
          {!solved && (attempts > 0 || answer !== "") && (
            <Button
              size="md"
              variant="outline"
              className="w-full"
              onClick={() =>
                onComplete({
                  solved: false,
                  attempts,
                  tokens,
                  cost,
                  modelUsed: model,
                })
              }
            >
              skip this level (unsolved · 0 score)
            </Button>
          )}
          <p className="font-mono text-[10px] text-fg-dim text-center pt-1">
            attempts {attempts} · {tokens.toLocaleString()} tok · ${cost.toFixed(4)}
          </p>
        </div>
      </section>

      <section className="w-1/2 flex flex-col">
        <header className="px-6 py-4 border-b border-border bg-bg-panel/40 flex items-start justify-between gap-4">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-fg-dim mb-1">
              reasoning trace
            </p>
            <h2 className="font-mono text-xl">
              {answer ? (
                <>
                  proposed: <span className="text-accent">{answer}</span>
                  <button
                    onClick={() => submit(answer)}
                    className="ml-3 font-mono text-xs uppercase tracking-[0.22em] text-primary hover:underline"
                  >
                    ↳ accept & try
                  </button>
                </>
              ) : busy ? (
                "thinking…"
              ) : (
                "watch it think."
              )}
            </h2>
          </div>
          {busy && (
            <ThinkingChip
              startedAt={thinkingSinceMs}
              chars={reasoning.length}
            />
          )}
        </header>
        <pre
          className={cn(
            "flex-1 overflow-y-auto p-6 font-mono text-xs leading-relaxed whitespace-pre-wrap",
            reasoning ? "text-fg-muted" : "text-fg-dim italic"
          )}
        >
          {reasoning ||
            (busy
              ? "reasoning models can take 30–120 seconds to warm up. the trace will appear here as soon as the model starts emitting tokens."
              : "no trace yet. press 'ask the model to solve it' and watch the chain of thought unspool.")}
        </pre>
      </section>

      {/* Vault unlock celebration — overlay appears the instant a correct
          answer locks in. Backdrop blur, mint border, the cracked digits pop
          in one by one with a stagger, a soft glow blooms behind. */}
      {solved && crackedCode && (
        <VaultOpenOverlay
          code={crackedCode}
          modelUsed={model}
          attempts={attempts}
          onProceed={() =>
            onComplete({
              solved: true,
              attempts,
              tokens,
              cost,
              modelUsed: model,
            })
          }
        />
      )}
    </div>
  );
}

function VaultOpenOverlay({
  code,
  modelUsed,
  attempts,
  onProceed,
}: {
  code: string;
  modelUsed: string;
  attempts: number;
  onProceed: () => void;
}) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center px-6 bg-bg/70 backdrop-blur-sm animate-vault-fade-in">
      {/* glow bloom behind the card */}
      <div
        aria-hidden
        className="absolute h-[420px] w-[420px] rounded-full bg-accent/25 blur-3xl animate-vault-glow pointer-events-none"
      />

      <div className="relative rounded-2xl border-2 border-accent bg-bg-panel/95 px-10 sm:px-16 py-10 text-center animate-vault-open shadow-[0_20px_60px_rgba(79,227,193,0.25)]">
        <p className="font-mono text-[10px] uppercase tracking-[0.32em] text-accent mb-4">
          ✓ vault open
        </p>

        <div className="flex gap-2 sm:gap-3 justify-center mb-6">
          {code.split("").map((d, i) => (
            <span
              key={i}
              className="font-mono text-5xl sm:text-7xl text-accent tabular-nums animate-digit-pop"
              style={{ animationDelay: `${i * 90}ms` }}
            >
              {d}
            </span>
          ))}
        </div>

        <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-fg-muted mb-8">
          cracked in {attempts} attempt{attempts === 1 ? "" : "s"} ·{" "}
          {shortModel(modelUsed)}
        </p>

        <Button variant="accent" size="lg" onClick={onProceed}>
          proceed →
        </Button>
      </div>
    </div>
  );
}

function shortModel(model: string): string {
  const tail = model.split("/").pop() ?? model;
  return tail.toLowerCase();
}

/** Status chip shown while the reasoning model is running. Updates every
 *  250ms with elapsed seconds + chars streamed so the player can see the
 *  request is alive even before the first reasoning token arrives. */
function ThinkingChip({
  startedAt,
  chars,
}: {
  startedAt: number | null;
  chars: number;
}) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (startedAt == null) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [startedAt]);
  if (startedAt == null) return null;
  const secs = Math.max(0, (now - startedAt) / 1000);
  return (
    <div className="flex flex-col items-end gap-1 shrink-0">
      <div className="flex items-center gap-2">
        <span className="h-2 w-2 rounded-full bg-primary animate-pulse" />
        <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-primary tabular-nums">
          thinking · {secs.toFixed(1)}s
        </span>
      </div>
      <span className="font-mono text-[10px] text-fg-dim tabular-nums">
        {chars.toLocaleString()} chars streamed
      </span>
    </div>
  );
}
