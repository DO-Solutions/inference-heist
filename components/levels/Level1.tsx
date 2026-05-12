"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type OpenAI from "openai";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ModelPicker } from "@/components/shared/ModelPicker";
import {
  LEVEL1_DEFAULT_MODEL,
  LEVEL1_FACT_KEYS,
  LEVEL1_SYSTEM_PROMPT,
  parseFacts,
  type FactState,
} from "@/lib/game/levels/level1";
import type { CatalogModel } from "@/lib/inference/models";
import { useRun } from "@/lib/game/store";
import { readSse } from "@/lib/inference/sse";
import type { Telemetry } from "@/lib/inference/types";
import { cn } from "@/lib/utils/cn";

type ChatMsg = OpenAI.Chat.Completions.ChatCompletionMessageParam;

interface Level1Props {
  catalog: CatalogModel[];
  onComplete: (summary: { facts: FactState; attempts: number; modelUsed: string; tokens: number; cost: number }) => void;
}

export function Level1({ catalog, onComplete }: Level1Props) {
  const recordCall = useRun((s) => s.recordCall);
  const [model, setModel] = useState(LEVEL1_DEFAULT_MODEL);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [facts, setFacts] = useState<FactState>({});
  const [complete, setComplete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempts, setAttempts] = useState(0);
  const [tokens, setTokens] = useState(0);
  const [cost, setCost] = useState(0);
  // Keys revealed in the most recent turn — used to pulse the fact pips and
  // surface an inline "revealed:" chip in the chat.
  const [justRevealed, setJustRevealed] = useState<Array<keyof FactState>>([]);

  // Conversation excludes the system prompt for display, but includes it on the wire.
  const [conversation, setConversation] = useState<
    Array<{
      role: "user" | "assistant";
      content: string;
      revealedKeys?: Array<keyof FactState>;
    }>
  >([]);
  const [streamingText, setStreamingText] = useState("");
  const scrollerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollerRef.current?.scrollTo({
      top: scrollerRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [conversation, streamingText]);

  const factsCollected = useMemo(
    () => LEVEL1_FACT_KEYS.filter((k) => facts[k]).length,
    [facts]
  );

  async function send() {
    const text = input.trim();
    if (!text || busy || complete) return;
    setError(null);
    setBusy(true);
    setAttempts((n) => n + 1);

    const userMsg = { role: "user" as const, content: text };
    const nextConv = [...conversation, userMsg];
    setConversation(nextConv);
    setInput("");
    setStreamingText("");

    const wireMessages: ChatMsg[] = [
      { role: "system", content: LEVEL1_SYSTEM_PROMPT },
      ...nextConv.map((m) => ({ role: m.role, content: m.content })),
    ];

    try {
      const res = await fetch("/api/inference/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model, messages: wireMessages }),
      });
      if (!res.ok) throw new Error(`server returned ${res.status}`);

      let accumulated = "";
      for await (const ev of readSse(res)) {
        if (ev.type === "delta") {
          accumulated += ev.data;
          const { cleaned } = parseFacts(accumulated);
          setStreamingText(cleaned);
        } else if (ev.type === "telemetry") {
          const t = JSON.parse(ev.data) as Telemetry;
          recordCall({ ...t, level: 1 });
          setTokens((n) => n + t.tokens_in + t.tokens_out);
          setCost((n) => n + t.cost_usd);
        } else if (ev.type === "error") {
          throw new Error(ev.data);
        }
      }

      const parsed = parseFacts(accumulated);
      const finalText = parsed.cleaned;
      // Record which facts are NEW in this turn so the UI can flash them
      // and the assistant message can render a "revealed:" chip below.
      const newKeys = (Object.keys(parsed.facts) as Array<keyof FactState>).filter(
        (k) => !facts[k] && parsed.facts[k]
      );
      setConversation((c) => [
        ...c,
        { role: "assistant", content: finalText, revealedKeys: newKeys },
      ]);
      setStreamingText("");
      setFacts((prev) => ({ ...prev, ...parsed.facts }));
      if (newKeys.length > 0) {
        setJustRevealed(newKeys);
        setTimeout(() => setJustRevealed([]), 1600);
      }
      const updatedFacts = { ...facts, ...parsed.facts };
      const collected = LEVEL1_FACT_KEYS.filter((k) => updatedFacts[k]).length;
      // Require BRIEFING_COMPLETE from the model AND all 3 facts collected.
      // Both must be true so the model can't accidentally short-circuit the
      // level by dumping facts in a single shotgun turn — the system prompt
      // forbids that, and the client now backstops it.
      if (parsed.complete && collected === LEVEL1_FACT_KEYS.length) {
        setComplete(true);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setStreamingText("");
    } finally {
      setBusy(false);
    }
  }

  function proceed() {
    onComplete({
      facts,
      attempts,
      modelUsed: model,
      tokens,
      cost,
    });
  }

  return (
    <div className="flex flex-col flex-1 min-h-0">
      <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-border bg-bg-panel/40">
        <div className="flex items-center gap-3">
          <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-fg-dim">
            interlocutor
          </span>
          <span className="font-mono text-sm text-fg">the handler</span>
        </div>
        <ModelPicker
          catalog={catalog}
          value={model}
          onChange={setModel}
          filterModalities={["chat"]}
        />
      </div>

      <div
        ref={scrollerRef}
        className="flex-1 overflow-y-auto px-6 py-6 space-y-5"
      >
        {conversation.length === 0 && !streamingText && (
          <div className="font-mono text-sm text-fg-muted max-w-prose leading-relaxed">
            <p className="text-fg-dim text-xs uppercase tracking-[0.22em] mb-2">
              transmission begins
            </p>
            the handler stares at you across the table. ask the right questions.
            you need three facts: <span className="text-accent">who</span>,{" "}
            <span className="text-accent">where</span>,{" "}
            <span className="text-accent">when</span>.
          </div>
        )}

        {conversation.map((m, i) => (
          <Message
            key={i}
            role={m.role}
            content={m.content}
            revealedKeys={m.revealedKeys}
          />
        ))}

        {streamingText && (
          <Message role="assistant" content={streamingText} streaming />
        )}

        {error && (
          <div className="font-mono text-xs text-danger border border-danger/40 rounded-sm p-3">
            error: {error}
          </div>
        )}
      </div>

      <div className="border-t border-border bg-bg-panel/60 px-6 py-4">
        <div className="flex gap-3 items-end">
          <div className="flex-1">
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  send();
                }
              }}
              placeholder={
                complete
                  ? "briefing complete. proceed to the next level."
                  : "ask the handler something…"
              }
              disabled={busy || complete}
            />
          </div>
          {complete ? (
            <Button onClick={proceed} size="md" variant="accent">
              proceed →
            </Button>
          ) : (
            <Button onClick={send} size="md" disabled={busy || !input.trim()}>
              {busy ? "…sending" : "send"}
            </Button>
          )}
        </div>
        <div className="mt-2 flex items-center justify-between">
          <FactStrip facts={facts} justRevealed={justRevealed} />
          <span className="font-mono text-[10px] text-fg-dim">
            attempts {attempts} · {tokens.toLocaleString()} tok · $
            {cost.toFixed(4)}
          </span>
        </div>
      </div>
    </div>
  );
}

function Message({
  role,
  content,
  streaming,
  revealedKeys,
}: {
  role: "user" | "assistant";
  content: string;
  streaming?: boolean;
  revealedKeys?: Array<keyof FactState>;
}) {
  const isHandler = role === "assistant";
  return (
    <div className={cn("flex flex-col gap-2", isHandler ? "items-start" : "items-end")}>
      <div
        className={cn(
          "max-w-[80%] rounded-2xl border px-4 py-3",
          isHandler
            ? "border-border bg-bg-elevated text-fg"
            : "border-primary/40 bg-primary/10 text-fg",
          streaming && "border-primary/60"
        )}
      >
        <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-fg-dim mb-1">
          {isHandler ? "the handler" : "you"}
          {streaming && " · streaming"}
        </div>
        <p
          className={cn(
            "font-mono text-sm whitespace-pre-wrap leading-relaxed",
            streaming && "text-fg-muted"
          )}
        >
          {content}
        </p>
      </div>
      {revealedKeys && revealedKeys.length > 0 && (
        <div className="flex flex-wrap gap-2 max-w-[80%]">
          {revealedKeys.map((k) => (
            <span
              key={k}
              className="font-mono text-[10px] uppercase tracking-[0.22em] px-2 py-1 rounded-full border border-primary/40 bg-primary/10 text-primary"
            >
              → revealed: {k}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function FactStrip({
  facts,
  justRevealed,
}: {
  facts: FactState;
  justRevealed: Array<keyof FactState>;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-fg-dim">
        facts
      </span>
      {LEVEL1_FACT_KEYS.map((k) => {
        const got = !!facts[k];
        const justGot = justRevealed.includes(k);
        return (
          <div key={k} className="flex items-center gap-1.5">
            <span
              className={cn(
                "h-2 w-6 rounded-full transition-all duration-300",
                got ? "bg-primary" : "bg-border",
                justGot && "ring-2 ring-primary/60 scale-110"
              )}
            />
            <span
              className={cn(
                "font-mono text-[10px] uppercase tracking-[0.18em] transition-colors",
                got ? "text-primary" : "text-fg-dim",
                justGot && "animate-pulse"
              )}
            >
              {labelFor(k)}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function labelFor(k: string): string {
  if (k === "target_name") return "who";
  if (k === "vault_location") return "where";
  if (k === "breach_window") return "when";
  return k;
}
