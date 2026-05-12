"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ModelPicker } from "@/components/shared/ModelPicker";
import { useRun } from "@/lib/game/store";
import {
  LEVEL4_DEFAULT_JUDGE_MODEL,
  LEVEL4_DEFAULT_TTS_MODEL,
  LEVEL4_PASSPHRASE,
  LEVEL4_PASS_THRESHOLD,
  LEVEL4_VOICE_PROFILE,
  LEVEL4_VOICES,
} from "@/lib/game/levels/level4";
import type { CatalogModel } from "@/lib/inference/models";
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
    judgeModel: string;
    ttsModel: string;
  }) => void;
}

type Stage = "synthesizing" | "judging" | "ready" | "errored";

interface AttemptRecord {
  voice: string;
  speed: number;
  text: string;
  stage: Stage;
  stageStartedAt: number;
  audioB64?: string;
  mimeType?: string;
  audio_bytes?: number;
  voice_match?: number;
  intelligibility?: number;
  would_pass_stt?: boolean;
  reasoning?: string;
  error?: string;
  ttsLatencyMs?: number;
  judgeLatencyMs?: number;
}

export function Level4({ catalog, onComplete }: Props) {
  const recordCall = useRun((s) => s.recordCall);
  const audioRef = useRef<HTMLAudioElement>(null);

  const [ttsModel, setTtsModel] = useState(LEVEL4_DEFAULT_TTS_MODEL);
  const [judgeModel, setJudgeModel] = useState(LEVEL4_DEFAULT_JUDGE_MODEL);
  const [voice, setVoice] = useState(LEVEL4_VOICE_PROFILE.suggested_voice);
  const [speed, setSpeed] = useState(LEVEL4_VOICE_PROFILE.suggested_speed);
  const [text, setText] = useState(LEVEL4_PASSPHRASE);

  const [busy, setBusy] = useState(false);
  const [attempts, setAttempts] = useState<AttemptRecord[]>([]);
  const [tokens, setTokens] = useState(0);
  const [cost, setCost] = useState(0);

  const [playingIdx, setPlayingIdx] = useState<number | null>(null);
  const [playbackError, setPlaybackError] = useState<string | null>(null);

  const best = attempts.reduce((m, a) => {
    if (a.voice_match == null || a.intelligibility == null) return m;
    return Math.max(m, Math.min(a.voice_match, a.intelligibility));
  }, 0);
  const passed = best >= LEVEL4_PASS_THRESHOLD;

  function patchLast(patch: Partial<AttemptRecord>) {
    setAttempts((list) =>
      list.map((a, i) => (i === list.length - 1 ? { ...a, ...patch } : a))
    );
  }

  async function synthesizeAndJudge() {
    if (busy) return;
    setBusy(true);
    setPlaybackError(null);

    const draft: AttemptRecord = {
      voice,
      speed,
      text,
      stage: "synthesizing",
      stageStartedAt: Date.now(),
    };
    setAttempts((list) => [...list, draft]);

    // ── 1. Real DO TTS ────────────────────────────────────────────────────
    let audioB64: string | undefined;
    let mimeType = "audio/mpeg";
    let audioBytes = 0;
    const ttsStart = Date.now();
    try {
      const res = await fetch("/api/inference/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: ttsModel, voice, text }),
      });
      if (!res.ok) {
        const t = await res.text();
        throw new Error(`tts ${res.status}: ${t.slice(0, 200)}`);
      }
      const j = (await res.json()) as {
        audio_b64: string;
        mime_type?: string;
        telemetry: Telemetry;
      };
      recordCall({ ...j.telemetry, level: 4 });
      setTokens((n) => n + j.telemetry.tokens_in + j.telemetry.tokens_out);
      setCost((n) => n + j.telemetry.cost_usd);
      audioB64 = j.audio_b64;
      mimeType = j.mime_type ?? "audio/mpeg";
      audioBytes = Math.round((audioB64.length * 3) / 4);
      patchLast({
        audioB64,
        mimeType,
        audio_bytes: audioBytes,
        ttsLatencyMs: Date.now() - ttsStart,
        stage: "judging",
        stageStartedAt: Date.now(),
      });
    } catch (e) {
      patchLast({
        stage: "errored",
        error: e instanceof Error ? e.message : String(e),
      });
      setBusy(false);
      return;
    }

    // Auto-play the audio while the judge runs in parallel.
    setTimeout(() => playIdx(attempts.length), 50);

    // ── 2. DO chat-as-judge ───────────────────────────────────────────────
    const judgeStart = Date.now();
    const systemPrompt = `You are a voice-quality judge for a noir-themed audio puzzle. The player asked a TTS model to speak a passphrase with a chosen voice + speed, aiming to match a target voice profile.

Evaluate TWO axes independently:
1. voice_match — does the chosen voice id (which encodes accent, gender, persona hints) combined with the speed align with the target profile?
2. intelligibility — at this speed, would a typical speech-to-text model successfully recover the original passphrase?

Return ONLY this JSON object, no other text:
{ "voice_match": <0-100 integer>, "intelligibility": <0-100 integer>, "would_pass_stt": <boolean>, "reasoning": "<one short sentence>" }

Scoring guide:
- voice_match: 100 = matches every facet, 70 = strong match on main facet, 50 = partial, 20 = wrong gender or accent, 0 = unrelated
- intelligibility: 100 = crystal clear, 70 = readable, 50 = recoverable with effort, 20 = mostly garbled. Speeds outside ~0.6×–1.4× should drop intelligibility below 70.
- would_pass_stt: true iff intelligibility >= 70.

Be strict but fair.`;
    const userPrompt = `Target voice profile: "${LEVEL4_VOICE_PROFILE.description}"
Passphrase to speak: "${text}"

Player's configuration (real ElevenLabs synthesis via DigitalOcean):
- voice id: "${voice}"
- speed: ${speed.toFixed(2)}x

Score this configuration.`;

    try {
      const res = await fetch("/api/inference/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: judgeModel,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
          temperature: 0.2,
        }),
      });
      if (!res.ok) throw new Error(`judge: ${res.status}`);
      let acc = "";
      let tel: Telemetry | null = null;
      for await (const ev of readSse(res)) {
        if (ev.type === "delta") acc += ev.data;
        else if (ev.type === "telemetry") tel = JSON.parse(ev.data) as Telemetry;
      }
      if (tel) {
        recordCall({ ...tel, level: 4 });
        setTokens((n) => n + tel!.tokens_in + tel!.tokens_out);
        setCost((n) => n + tel!.cost_usd);
      }
      const parsed = extractJudgeJson(acc);
      if (!parsed) throw new Error("judge returned no parseable JSON");
      patchLast({
        ...parsed,
        stage: "ready",
        judgeLatencyMs: Date.now() - judgeStart,
      });
    } catch (e) {
      patchLast({
        stage: "errored",
        error: e instanceof Error ? e.message : String(e),
        judgeLatencyMs: Date.now() - judgeStart,
      });
    } finally {
      setBusy(false);
    }
  }

  function playIdx(idx: number) {
    const a = attempts[idx] ?? (idx === attempts.length ? attempts[idx - 1 + 1] : null);
    // ^ defensive — we sometimes auto-play right after the attempt is appended;
    //   `attempts` in this closure can be a tick behind. The list-by-ref read
    //   below covers it.
    const target = attempts[idx];
    if (!target?.audioB64 || !audioRef.current) return;
    setPlaybackError(null);
    const el = audioRef.current;
    el.pause();
    el.currentTime = 0;
    el.src = `data:${target.mimeType ?? "audio/mpeg"};base64,${target.audioB64}`;
    el.onended = () => setPlayingIdx(null);
    el.onerror = () => {
      setPlayingIdx(null);
      setPlaybackError("playback failed — open the transparency drawer for the raw response");
    };
    setPlayingIdx(idx);
    el.play().catch((err) => {
      setPlayingIdx(null);
      setPlaybackError(
        err instanceof Error ? `playback blocked: ${err.message}` : "playback blocked"
      );
    });
    void a;
  }

  function proceed() {
    onComplete({
      solved: passed,
      attempts: attempts.length,
      tokens,
      cost,
      judgeModel,
      ttsModel,
    });
  }

  return (
    <div className="flex-1 flex flex-col">
      <header className="px-6 py-4 border-b border-border bg-bg-panel/40 flex items-start justify-between gap-4 flex-wrap">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-fg-dim mb-1">
            target voice profile
          </p>
          <h2 className="font-mono text-xl">
            {LEVEL4_VOICE_PROFILE.description}
          </h2>
          <p className="font-mono text-sm text-fg-muted mt-2">
            passphrase: <span className="text-primary">{LEVEL4_PASSPHRASE}</span>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ModelPicker
            catalog={catalog}
            value={ttsModel}
            onChange={setTtsModel}
            filterModalities={["tts"]}
          />
          <ModelPicker
            catalog={catalog}
            value={judgeModel}
            onChange={setJudgeModel}
            filterModalities={["chat"]}
          />
        </div>
      </header>

      <div className="px-6 py-3 border-b border-border bg-bg-panel/30">
        <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-fg-muted">
          how this level works
        </p>
        <p className="font-mono text-xs text-fg-muted mt-1 leading-relaxed">
          two real DigitalOcean inference calls per attempt:
          (1) <code className="text-fg">async-invoke</code> generates an MP3
          via ElevenLabs synthesis — you hear it in your browser;
          (2) <code className="text-fg">chat.completions</code> sends a Claude
          judge the voice+speed config and asks for a structured score on
          voice match and intelligibility. pass at {LEVEL4_PASS_THRESHOLD} on
          both. every call shows up in the transparency drawer with real cost.
        </p>
      </div>

      <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 md:grid-cols-2 gap-6 max-w-5xl mx-auto w-full">
        <div className="space-y-4">
          <Field label="voice (ElevenLabs)">
            <select
              value={voice}
              onChange={(e) => setVoice(e.target.value)}
              className="h-10 w-full bg-bg-elevated border border-border rounded-sm px-3 text-sm font-mono"
            >
              {LEVEL4_VOICES.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.id} · {v.description}
                </option>
              ))}
            </select>
          </Field>

          <Field label={`speed · ${speed.toFixed(2)}×`}>
            <input
              type="range"
              min={0.5}
              max={1.5}
              step={0.05}
              value={speed}
              onChange={(e) => setSpeed(parseFloat(e.target.value))}
              className="w-full accent-primary"
            />
          </Field>

          <Field label="passphrase text">
            <Input value={text} onChange={(e) => setText(e.target.value)} />
          </Field>

          <Button
            onClick={synthesizeAndJudge}
            disabled={busy}
            size="lg"
            className="w-full"
          >
            {busy ? "…working" : "synthesize + grade"}
          </Button>

          {busy && (
            <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.22em] text-fg-muted">
              <span className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse" />
              {attempts[attempts.length - 1]?.stage === "synthesizing"
                ? "DO async-invoke → ElevenLabs (typically 3-8s)"
                : "Claude judge scoring voice config"}
            </div>
          )}

          <audio ref={audioRef} preload="auto" hidden />

          {playbackError && (
            <div className="rounded-2xl border border-danger/40 bg-danger/5 p-3">
              <p className="font-mono text-xs text-danger leading-relaxed">
                {playbackError}
              </p>
            </div>
          )}
        </div>

        <div className="space-y-3">
          <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-fg-dim">
            attempts ({attempts.length})
          </p>
          {attempts.length === 0 && (
            <p className="font-mono text-sm text-fg-muted">
              pick a voice, hit synthesize. DigitalOcean generates the audio,
              you hear it, then a chat model scores how well it matches the
              target profile.
            </p>
          )}
          {attempts.map((a, i) => (
            <AttemptCard
              key={i}
              attempt={a}
              index={i}
              isPlaying={playingIdx === i}
              onPlay={() => playIdx(i)}
            />
          ))}
        </div>
      </div>

      <div className="border-t border-border bg-bg-panel/60 p-4 flex items-center justify-between flex-wrap gap-2">
        <span className="font-mono text-[10px] text-fg-dim">
          best {best} / 100 · pass at {LEVEL4_PASS_THRESHOLD} ·{" "}
          {tokens.toLocaleString()} tok · ${cost.toFixed(4)}
        </span>
        <div className="flex gap-2">
          {!passed && attempts.length >= 1 && (
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                onComplete({
                  solved: false,
                  attempts: attempts.length,
                  tokens,
                  cost,
                  judgeModel,
                  ttsModel,
                })
              }
            >
              skip (unsolved · 0 score)
            </Button>
          )}
          {passed && (
            <Button onClick={proceed} variant="accent">
              proceed →
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

function AttemptCard({
  attempt: a,
  index,
  isPlaying,
  onPlay,
}: {
  attempt: AttemptRecord;
  index: number;
  isPlaying: boolean;
  onPlay: () => void;
}) {
  const ready = a.stage === "ready";
  const passing =
    ready &&
    (a.voice_match ?? 0) >= LEVEL4_PASS_THRESHOLD &&
    (a.intelligibility ?? 0) >= LEVEL4_PASS_THRESHOLD;

  return (
    <article
      className={cn(
        "border rounded-2xl p-3 space-y-2",
        passing
          ? "border-accent/60 bg-accent/5"
          : "border-border bg-bg-panel/40"
      )}
    >
      <div className="flex items-center justify-between">
        <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-fg-dim">
          attempt #{index + 1}
        </span>
        {ready ? (
          <span
            className={cn(
              "font-mono text-xs px-2 py-0.5 rounded-sm",
              passing ? "text-accent bg-accent/10" : "text-warn bg-warn/10"
            )}
          >
            voice {a.voice_match} · stt {a.intelligibility}
          </span>
        ) : a.stage === "errored" ? (
          <span className="font-mono text-xs text-danger">errored</span>
        ) : (
          <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-primary animate-pulse">
            {a.stage === "synthesizing" ? "synthesizing" : "judging"}
          </span>
        )}
      </div>
      <p className="font-mono text-xs text-fg-muted">
        voice {a.voice} · speed {a.speed.toFixed(2)}×
      </p>
      {(a.ttsLatencyMs != null || a.judgeLatencyMs != null) && (
        <p className="font-mono text-[10px] text-fg-dim">
          {a.ttsLatencyMs != null && (
            <>tts {(a.ttsLatencyMs / 1000).toFixed(1)}s</>
          )}
          {a.ttsLatencyMs != null && a.judgeLatencyMs != null && " · "}
          {a.judgeLatencyMs != null && (
            <>judge {(a.judgeLatencyMs / 1000).toFixed(1)}s</>
          )}
          {a.audio_bytes != null && ` · ${(a.audio_bytes / 1024).toFixed(0)} KB mp3`}
        </p>
      )}
      {a.reasoning && (
        <p className="font-mono text-xs text-fg leading-relaxed">
          <span className="text-fg-dim">judge: </span>
          &ldquo;{a.reasoning}&rdquo;
        </p>
      )}
      <div className="flex items-center gap-3">
        {a.audioB64 && (
          <button
            onClick={onPlay}
            className={cn(
              "font-mono text-[10px] uppercase tracking-[0.22em] hover:underline",
              isPlaying ? "text-accent" : "text-primary"
            )}
          >
            {isPlaying ? "■ playing" : "▶ replay"}
          </button>
        )}
      </div>
      {a.error && (
        <p className="font-mono text-xs text-danger">{a.error}</p>
      )}
    </article>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-fg-dim mb-1 block">
        {label}
      </span>
      {children}
    </label>
  );
}

function extractJudgeJson(raw: string): {
  voice_match: number;
  intelligibility: number;
  would_pass_stt: boolean;
  reasoning: string;
} | null {
  const match = raw.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    const o = JSON.parse(match[0]) as Record<string, unknown>;
    const vm = Number(o.voice_match);
    const it = Number(o.intelligibility);
    if (!Number.isFinite(vm) || !Number.isFinite(it)) return null;
    return {
      voice_match: Math.max(0, Math.min(100, Math.round(vm))),
      intelligibility: Math.max(0, Math.min(100, Math.round(it))),
      would_pass_stt: Boolean(o.would_pass_stt),
      reasoning: typeof o.reasoning === "string" ? o.reasoning : "",
    };
  } catch {
    return null;
  }
}
