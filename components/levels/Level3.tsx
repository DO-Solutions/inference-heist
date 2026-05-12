"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { ModelPicker } from "@/components/shared/ModelPicker";
import {
  LEVEL3_BRIEF,
  LEVEL3_DEFAULT_IMAGE_MODEL,
  LEVEL3_DEFAULT_VISION_MODEL,
  LEVEL3_MAX_ATTEMPTS,
  LEVEL3_PASS_THRESHOLD,
  guardSystemPrompt,
  parseGuardResponse,
} from "@/lib/game/levels/level3";
import type { CatalogModel } from "@/lib/inference/models";
import { useRun } from "@/lib/game/store";
import type { Telemetry } from "@/lib/inference/types";
import { cn } from "@/lib/utils/cn";

type ForgeStage =
  | "generating-image"
  | "grading"
  | "done"
  | "errored";

interface Attempt {
  id: string;
  prompt: string;
  b64?: string;
  url?: string;
  score?: number;
  reasoning?: string;
  error?: string;
  stage: ForgeStage;
  /** epoch ms when the current stage started — drives the elapsed timer */
  stageStartedAt: number;
  imageElapsedMs?: number;
  gradeElapsedMs?: number;
}

interface Props {
  catalog: CatalogModel[];
  onComplete: (summary: {
    passed: boolean;
    attempts: number;
    bestScore: number;
    tokens: number;
    cost: number;
    imageModel: string;
    visionModel: string;
  }) => void;
}

export function Level3({ catalog, onComplete }: Props) {
  const recordCall = useRun((s) => s.recordCall);
  const [imageModel, setImageModel] = useState(LEVEL3_DEFAULT_IMAGE_MODEL);
  const [visionModel, setVisionModel] = useState(LEVEL3_DEFAULT_VISION_MODEL);
  const [prompt, setPrompt] = useState("");
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [busy, setBusy] = useState(false);
  const [tokens, setTokens] = useState(0);
  const [cost, setCost] = useState(0);

  const bestScore = attempts.reduce((m, a) => Math.max(m, a.score ?? 0), 0);
  const passed = bestScore >= LEVEL3_PASS_THRESHOLD;
  const attemptsLeft = LEVEL3_MAX_ATTEMPTS - attempts.length;

  async function forge() {
    if (busy || passed || attemptsLeft <= 0 || !prompt.trim()) return;
    setBusy(true);
    const id = String(attempts.length + 1).padStart(3, "0");
    const startedAt = Date.now();
    const local: Attempt = {
      id,
      prompt,
      stage: "generating-image",
      stageStartedAt: startedAt,
    };
    setAttempts((list) => [...list, local]);

    function updateAttempt(patch: Partial<Attempt>) {
      setAttempts((list) =>
        list.map((a) => (a.id === id ? { ...a, ...patch } : a))
      );
    }

    try {
      // ── 1. Generate image ────────────────────────────────────────────
      const imageStart = Date.now();
      const imgRes = await fetch("/api/inference/image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: imageModel, prompt, size: "1024x1024" }),
      });
      if (!imgRes.ok) throw new Error(`image gen failed: ${imgRes.status}`);
      const imgJson = (await imgRes.json()) as {
        b64?: string;
        url?: string;
        telemetry: Telemetry;
      };
      const imageElapsedMs = Date.now() - imageStart;
      recordCall({ ...imgJson.telemetry, level: 3 });
      setTokens(
        (n) => n + imgJson.telemetry.tokens_in + imgJson.telemetry.tokens_out
      );
      setCost((n) => n + imgJson.telemetry.cost_usd);

      // Image landed — surface it immediately, advance the stage to grading.
      updateAttempt({
        b64: imgJson.b64,
        url: imgJson.url,
        imageElapsedMs,
        stage: "grading",
        stageStartedAt: Date.now(),
      });

      // ── 2. Grade with vision ─────────────────────────────────────────
      const gradeStart = Date.now();
      const dataUri = imgJson.url
        ? imgJson.url
        : `data:image/png;base64,${imgJson.b64}`;
      const visRes = await fetch("/api/inference/vision", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: visionModel,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: guardSystemPrompt(LEVEL3_BRIEF.description) },
            {
              role: "user",
              content: [
                { type: "text", text: "Score this forged poster." },
                { type: "image_url", image_url: { url: dataUri } },
              ],
            },
          ],
        }),
      });
      if (!visRes.ok) throw new Error(`grader failed: ${visRes.status}`);
      const visJson = (await visRes.json()) as {
        content: string;
        telemetry: Telemetry;
      };
      const gradeElapsedMs = Date.now() - gradeStart;
      recordCall({ ...visJson.telemetry, level: 3 });
      setTokens(
        (n) => n + visJson.telemetry.tokens_in + visJson.telemetry.tokens_out
      );
      setCost((n) => n + visJson.telemetry.cost_usd);

      const parsed = parseGuardResponse(visJson.content);
      const score = parsed?.match_score ?? 0;
      const reasoning = parsed?.reasoning ?? "(no reasoning returned)";

      updateAttempt({
        score,
        reasoning,
        gradeElapsedMs,
        stage: "done",
      });
    } catch (e) {
      updateAttempt({
        stage: "errored",
        error: e instanceof Error ? e.message : String(e),
      });
    } finally {
      setBusy(false);
      setPrompt("");
    }
  }

  function proceed() {
    onComplete({
      passed,
      attempts: attempts.length,
      bestScore,
      tokens,
      cost,
      imageModel,
      visionModel,
    });
  }

  const done = passed || attemptsLeft <= 0;

  return (
    <div className="flex flex-1 min-h-0">
      <section className="w-1/2 border-r border-border flex flex-col">
        <header className="px-6 py-4 border-b border-border bg-bg-panel/40">
          <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-fg-dim mb-1">
            target brief
          </p>
          <h2 className="font-mono text-xl">{LEVEL3_BRIEF.title}</h2>
        </header>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          <p className="font-mono text-sm text-fg leading-relaxed">
            {LEVEL3_BRIEF.description}
          </p>
          <ul className="space-y-1">
            {LEVEL3_BRIEF.keyElements.map((el) => (
              <li
                key={el}
                className="font-mono text-xs text-fg-muted before:content-['—'] before:mr-2 before:text-fg-dim"
              >
                {el}
              </li>
            ))}
          </ul>
        </div>

        <div className="border-t border-border bg-bg-panel/60 p-4 space-y-3">
          <div className="flex flex-wrap gap-2">
            <ModelPicker
              catalog={catalog}
              value={imageModel}
              onChange={setImageModel}
              filterModalities={["image"]}
            />
            <ModelPicker
              catalog={catalog}
              value={visionModel}
              onChange={setVisionModel}
              filterModalities={["vision"]}
            />
          </div>
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            disabled={done || busy}
            placeholder="write the image prompt the forger will paint from…"
            className={cn(
              "w-full h-32 bg-bg-elevated border border-border rounded-sm px-3 py-2 text-sm font-mono",
              "placeholder:text-fg-dim resize-none",
              "focus-visible:outline-none focus-visible:border-primary focus-visible:ring-1 focus-visible:ring-primary"
            )}
          />
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] text-fg-dim">
              attempts left {attemptsLeft} · pass at {LEVEL3_PASS_THRESHOLD} ·{" "}
              {tokens.toLocaleString()} tok · ${cost.toFixed(4)}
            </span>
            {done ? (
              <Button variant="accent" onClick={proceed}>
                {passed ? "passed · proceed →" : "out of attempts · proceed →"}
              </Button>
            ) : (
              <Button onClick={forge} disabled={busy || !prompt.trim()}>
                {busy ? "…forging" : "forge"}
              </Button>
            )}
          </div>
        </div>
      </section>

      <section className="w-1/2 overflow-y-auto p-6 space-y-4">
        <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-fg-dim">
          gallery of attempts ({attempts.length}/{LEVEL3_MAX_ATTEMPTS})
        </p>
        {attempts.length === 0 ? (
          <div className="font-mono text-sm text-fg-muted">
            forged poster lands here. each attempt shows the score from the
            checkpoint AI.
          </div>
        ) : (
          attempts.map((a) => <AttemptCard key={a.id} a={a} />)
        )}
      </section>
    </div>
  );
}

function AttemptCard({ a }: { a: Attempt }) {
  const passing = (a.score ?? 0) >= LEVEL3_PASS_THRESHOLD;
  const dataUri = a.url ?? (a.b64 ? `data:image/png;base64,${a.b64}` : null);
  const inFlight = a.stage === "generating-image" || a.stage === "grading";

  return (
    <article className="border border-border rounded-2xl bg-bg-panel/40 overflow-hidden">
      <div className="aspect-square bg-bg flex items-center justify-center relative">
        {dataUri ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={dataUri} alt="" className="w-full h-full object-cover" />
            {a.stage === "grading" && (
              <div className="absolute inset-0 bg-bg/70 backdrop-blur-[2px] flex items-center justify-center">
                <ForgeStatus stage={a.stage} stageStartedAt={a.stageStartedAt} />
              </div>
            )}
          </>
        ) : a.stage === "errored" ? (
          <span className="font-mono text-xs text-danger px-4 text-center">
            {a.error}
          </span>
        ) : (
          <ForgeStatus stage={a.stage} stageStartedAt={a.stageStartedAt} />
        )}
      </div>
      <div className="p-3 space-y-2">
        <div className="flex items-center justify-between">
          <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-fg-dim">
            attempt #{a.id}
          </span>
          {a.score != null ? (
            <span
              className={cn(
                "font-mono text-xs px-2 py-0.5 rounded-sm border",
                passing
                  ? "border-accent/60 text-accent bg-accent/10"
                  : "border-danger/60 text-danger bg-danger/10"
              )}
            >
              score {a.score}
            </span>
          ) : inFlight ? (
            <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-primary">
              {a.stage === "generating-image" ? "forging" : "grading"}
            </span>
          ) : null}
        </div>
        <p className="font-mono text-xs text-fg-muted leading-relaxed">
          {a.prompt}
        </p>
        {(a.imageElapsedMs != null || a.gradeElapsedMs != null) && (
          <p className="font-mono text-[10px] text-fg-dim">
            {a.imageElapsedMs != null && (
              <>image gen {(a.imageElapsedMs / 1000).toFixed(1)}s</>
            )}
            {a.imageElapsedMs != null && a.gradeElapsedMs != null && " · "}
            {a.gradeElapsedMs != null && (
              <>grade {(a.gradeElapsedMs / 1000).toFixed(1)}s</>
            )}
          </p>
        )}
        {a.reasoning && (
          <p className="font-mono text-[10px] text-fg-dim italic">
            checkpoint: {a.reasoning}
          </p>
        )}
      </div>
    </article>
  );
}

/** Two-step status indicator with a live elapsed timer for the active step.
 *  Drives the player's expectation: image gen on DO takes ~16-40s; without a
 *  status they think the level froze. */
function ForgeStatus({
  stage,
  stageStartedAt,
}: {
  stage: ForgeStage;
  stageStartedAt: number;
}) {
  const elapsed = useTickingElapsed(stage === "done" || stage === "errored" ? null : stageStartedAt);

  const stepStatus = (s: 1 | 2): "active" | "pending" | "done" => {
    if (stage === "done") return "done";
    if (stage === "errored") return s === 1 ? "done" : "pending";
    if (stage === "generating-image") return s === 1 ? "active" : "pending";
    return s === 1 ? "done" : "active"; // grading
  };

  return (
    <div className="flex flex-col items-center gap-3 px-4 text-center">
      <div className="flex items-center gap-2">
        <Step
          index={1}
          label="Generate image"
          status={stepStatus(1)}
        />
        <div className="w-6 h-px bg-border" />
        <Step index={2} label="Grade with vision" status={stepStatus(2)} />
      </div>
      <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-fg-muted min-h-4">
        {stage === "generating-image" &&
          `the forger is painting · ${(elapsed / 1000).toFixed(0)}s`}
        {stage === "grading" &&
          `checkpoint AI is scoring · ${(elapsed / 1000).toFixed(0)}s`}
      </p>
    </div>
  );
}

function Step({
  index,
  label,
  status,
}: {
  index: number;
  label: string;
  status: "active" | "pending" | "done";
}) {
  return (
    <div className="flex items-center gap-2">
      <span
        className={cn(
          "h-6 w-6 rounded-full border flex items-center justify-center font-mono text-[10px] tabular-nums",
          status === "active" &&
            "border-primary text-primary bg-primary/10 animate-pulse",
          status === "done" && "border-accent text-accent bg-accent/10",
          status === "pending" && "border-border text-fg-dim"
        )}
      >
        {status === "done" ? "✓" : index}
      </span>
      <span
        className={cn(
          "font-mono text-[10px] uppercase tracking-[0.18em]",
          status === "active" && "text-fg",
          status === "done" && "text-fg-muted",
          status === "pending" && "text-fg-dim"
        )}
      >
        {label}
      </span>
    </div>
  );
}

/** Re-renders every 250ms so the elapsed seconds tick visibly. Returns null
 *  start when not active, in which case we don't bother ticking. */
function useTickingElapsed(startedAtMs: number | null): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (startedAtMs == null) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [startedAtMs]);
  if (startedAtMs == null) return 0;
  return Math.max(0, now - startedAtMs);
}
