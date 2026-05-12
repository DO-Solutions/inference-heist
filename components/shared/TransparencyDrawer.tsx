"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import type { TelemetryEntry } from "@/lib/inference/types";
import { hasPrice } from "@/lib/inference/pricing";
import { cn } from "@/lib/utils/cn";
import { curlChatSnippet, nodeChatSnippet } from "@/lib/inference/snippet";
import { useRun } from "@/lib/game/store";

const AUTO_OPEN_FLAG = "heist:drawer-seen";

interface Props {
  /** Override the store-fed entries (used for static previews / docs). */
  entries?: TelemetryEntry[];
  /** Auto-open the first time per session. Spec §10.2: "auto-expands the
   *  first time in a session." */
  autoOpenOnFirstSession?: boolean;
}

export function TransparencyDrawer({
  entries: entriesOverride,
  autoOpenOnFirstSession = true,
}: Props) {
  const storeEntries = useRun((s) => s.apiCallLog);
  const entries = entriesOverride ?? storeEntries;
  const [open, setOpen] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(entries[0]?.id ?? null);

  useEffect(() => {
    if (!autoOpenOnFirstSession || typeof window === "undefined") return;
    if (entries.length === 0) return;
    if (sessionStorage.getItem(AUTO_OPEN_FLAG)) return;
    sessionStorage.setItem(AUTO_OPEN_FLAG, "1");
    setOpen(true);
  }, [autoOpenOnFirstSession, entries.length]);

  const active = useMemo(
    () => entries.find((e) => e.id === activeId) ?? entries[0],
    [entries, activeId]
  );

  return (
    <>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger asChild>
          <button
            type="button"
            className={cn(
              "fixed right-0 top-1/2 -translate-y-1/2 z-20",
              "bg-bg-panel border border-r-0 border-border",
              "rounded-l-md px-2 py-4",
              "flex flex-col items-center gap-2",
              "hover:bg-bg-elevated transition-colors",
              "group"
            )}
            aria-label="Open transparency drawer"
          >
            <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-fg-dim rotate-180 [writing-mode:vertical-rl]">
              show your work
            </span>
            <span
              className={cn(
                "h-1.5 w-1.5 rounded-full bg-primary",
                entries.length > 0 && "animate-pulse"
              )}
            />
            <span className="font-mono text-[10px] text-fg-muted tabular-nums">
              {entries.length}
            </span>
          </button>
        </SheetTrigger>
        <SheetContent className="sm:max-w-[680px] lg:max-w-[840px] xl:max-w-[960px]">
          <SheetHeader>
            <SheetTitle>transparency // show your work</SheetTitle>
            <button
              onClick={() => setOpen(false)}
              className="text-fg-dim hover:text-fg text-sm"
              aria-label="Close drawer"
            >
              ✕
            </button>
          </SheetHeader>

          {entries.length === 0 ? (
            <div className="flex-1 px-6 py-12 text-sm text-fg-muted">
              no inference calls yet. once you talk to the handler, every call
              shows up here.
            </div>
          ) : (
            <div className="flex flex-1 min-h-0">
              <CallTimeline
                entries={entries}
                activeId={active?.id ?? null}
                onSelect={setActiveId}
              />
              {active && <CallDetail entry={active} />}
            </div>
          )}
        </SheetContent>
      </Sheet>
    </>
  );
}

function CallTimeline({
  entries,
  activeId,
  onSelect,
}: {
  entries: TelemetryEntry[];
  activeId: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <nav
      aria-label="Call timeline"
      className="w-44 shrink-0 border-r border-border overflow-y-auto"
    >
      <ul>
        {entries.map((e, i) => {
          const active = e.id === activeId;
          return (
            <li key={e.id}>
              <button
                onClick={() => onSelect(e.id)}
                className={cn(
                  "w-full text-left px-4 py-3 border-b border-border/60",
                  "hover:bg-bg-elevated transition-colors",
                  active && "bg-bg-elevated"
                )}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-fg-dim">
                    #{String(i + 1).padStart(2, "0")}
                  </span>
                  <span className="font-mono text-[10px] text-fg-dim tabular-nums">
                    {e.latency_ms}ms
                  </span>
                </div>
                <div className="font-mono text-xs text-fg truncate">
                  {e.endpoint}
                </div>
                <div className="font-mono text-[10px] text-fg-muted truncate">
                  {shortModel(e.model)}
                </div>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function CallDetail({ entry }: { entry: TelemetryEntry }) {
  return (
    <div className="flex-1 min-w-0 flex flex-col">
      <div className="px-6 pt-4">
        <Tabs defaultValue="summary" className="flex flex-col h-full">
          <TabsList>
            <TabsTrigger value="summary">summary</TabsTrigger>
            <TabsTrigger value="request">request</TabsTrigger>
            <TabsTrigger value="response">response</TabsTrigger>
            <TabsTrigger value="snippet">snippet</TabsTrigger>
          </TabsList>

          <TabsContent value="summary" className="flex-1 overflow-y-auto">
            <Summary entry={entry} />
          </TabsContent>

          <TabsContent value="request" className="flex-1 overflow-y-auto">
            <JsonBlock value={entry.raw_request} />
          </TabsContent>

          <TabsContent value="response" className="flex-1 overflow-y-auto">
            <JsonBlock value={entry.raw_response} />
          </TabsContent>

          <TabsContent value="snippet" className="flex-1 overflow-y-auto">
            <SnippetTabs entry={entry} />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

function Summary({ entry }: { entry: TelemetryEntry }) {
  const priced = hasPrice(entry.model);
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-4 py-2">
      <Row label="model" value={shortModel(entry.model)} />
      <Row label="endpoint" value={entry.endpoint} />
      <Row label="latency" value={`${entry.latency_ms} ms`} />
      <Row
        label="tokens"
        value={`${entry.tokens_in.toLocaleString()} in · ${entry.tokens_out.toLocaleString()} out`}
      />
      <Row
        label="cost"
        value={priced ? `$${entry.cost_usd.toFixed(6)}` : "(price not available)"}
      />
      <Row label="when" value={new Date(entry.at).toLocaleTimeString()} />
    </dl>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="font-mono text-[10px] uppercase tracking-[0.22em] text-fg-dim mb-1">
        {label}
      </dt>
      <dd className="font-mono text-sm text-fg break-all">{value}</dd>
    </div>
  );
}

function JsonBlock({ value }: { value: unknown }) {
  const text = useMemo(() => {
    try {
      return JSON.stringify(value, null, 2);
    } catch {
      return String(value);
    }
  }, [value]);
  return (
    <pre className="font-mono text-xs leading-relaxed bg-bg border border-border rounded-sm p-4 overflow-auto whitespace-pre text-fg-muted max-h-[60vh]">
      {text}
    </pre>
  );
}

function SnippetTabs({ entry }: { entry: TelemetryEntry }) {
  // Spec §10.2: copy-paste tabs for Python / curl / Node — runnable as-is.
  const python = entry.request_snippet || "(no python snippet recorded)";
  const isChat = entry.endpoint.startsWith("chat.completions");
  const curl = isChat
    ? curlChatSnippet({
        model: entry.model,
        messages:
          (entry.raw_request as { messages?: unknown } | null)?.messages ?? [],
      })
    : "(curl snippet only generated for chat endpoints right now)";
  const node = isChat
    ? nodeChatSnippet({
        model: entry.model,
        messages:
          (entry.raw_request as { messages?: unknown } | null)?.messages ?? [],
      })
    : "(node snippet only generated for chat endpoints right now)";

  return (
    <Tabs defaultValue="python" className="flex flex-col">
      <TabsList>
        <TabsTrigger value="python">python</TabsTrigger>
        <TabsTrigger value="curl">curl</TabsTrigger>
        <TabsTrigger value="node">node</TabsTrigger>
      </TabsList>
      <TabsContent value="python">
        <CopyableBlock text={python} />
      </TabsContent>
      <TabsContent value="curl">
        <CopyableBlock text={curl} />
      </TabsContent>
      <TabsContent value="node">
        <CopyableBlock text={node} />
      </TabsContent>
    </Tabs>
  );
}

function CopyableBlock({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="relative">
      <button
        onClick={async () => {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 1200);
        }}
        className={cn(
          "absolute top-2 right-2 font-mono text-[10px] uppercase tracking-[0.22em] px-2 py-1 rounded-sm",
          "border border-border-strong bg-bg/80 text-fg-muted",
          "hover:bg-bg-elevated hover:text-fg transition-colors"
        )}
      >
        {copied ? "copied" : "copy"}
      </button>
      <pre className="font-mono text-xs leading-relaxed bg-bg border border-border rounded-sm p-4 overflow-auto whitespace-pre text-fg-muted max-h-[60vh]">
        {text}
      </pre>
    </div>
  );
}

function shortModel(model: string): string {
  // "meta-llama/Llama-3.3-70B-Instruct" → "llama-3.3-70b"
  const tail = model.split("/").pop() ?? model;
  return tail.toLowerCase().replace(/-instruct.*$/, "");
}
