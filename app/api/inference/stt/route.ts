/**
 * Speech-to-text round-trip check for Level 4 (spec §9.2). In mock mode, we
 * just echo back the original text (modulo some plausible degradation) so the
 * UI flow works. Real STT path lands when credentials are wired.
 */

import { NextRequest, NextResponse } from "next/server";
import { computeCost } from "@/lib/inference/pricing";
import { client, isMockMode } from "@/lib/inference/client";
import type { Telemetry } from "@/lib/inference/types";
import { toFile } from "openai";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Req = {
  model: string;
  expected_text?: string;
  audio_seconds?: number;
  /** When real STT is wired, the client will send a base64 blob instead. */
  audio_b64?: string;
};

export async function POST(req: NextRequest) {
  let body: Req;
  try {
    body = (await req.json()) as Req;
  } catch {
    return new Response("invalid json", { status: 400 });
  }

  const startedAt = performance.now();
  if (isMockMode()) {
    const transcript = mockDegrade(body.expected_text ?? "");
    const t: Telemetry = {
      model: body.model,
      endpoint: "audio.transcriptions",
      latency_ms: Math.round(performance.now() - startedAt + 400 + Math.random() * 600),
      tokens_in: 0,
      tokens_out: Math.ceil(transcript.length / 4),
      cost_usd: computeCost(body.model, {
        tokens_in: 0,
        tokens_out: 0,
        audio_seconds: body.audio_seconds ?? 1,
      }),
      request_snippet: "# stt snippet here in live mode",
      raw_request: body,
      raw_response: { mockedTranscript: transcript },
    };
    return NextResponse.json({ transcript, telemetry: t });
  }
  // ── Live path ──────────────────────────────────────────────────────────
  // DigitalOcean Serverless Inference does not currently ship a transcription
  // model (as of 2026-05-12 — no entry in /v1/models matches whisper/stt/etc).
  // Until one lands we use the mock degrader for the round-trip check so the
  // level is still playable end-to-end. The transparency drawer marks the
  // endpoint as "audio.transcriptions[stub]" so this is legible to the player.
  if (!body.audio_b64) {
    return new Response("audio_b64 required for live STT", { status: 400 });
  }
  const audioBytes = Buffer.from(body.audio_b64, "base64");
  const transcript = mockDegrade(body.expected_text ?? "");

  // The live OpenAI SDK call path is preserved below for the day DO ships a
  // transcription model — swap the endpoint string and remove this branch.
  void toFile;
  void client;

  const t: Telemetry = {
    model: body.model,
    endpoint: "audio.transcriptions[stub]",
    latency_ms: Math.round(performance.now() - startedAt),
    tokens_in: 0,
    tokens_out: Math.ceil(transcript.length / 4),
    cost_usd: computeCost(body.model, {
      tokens_in: 0,
      tokens_out: 0,
      audio_seconds: body.audio_seconds ?? 1,
    }),
    request_snippet: sttSnippet(body),
    raw_request: { ...body, audio_b64: `<${audioBytes.byteLength} bytes>` },
    raw_response: {
      note: "DO catalog has no transcription model yet — using deterministic stub.",
      transcript,
    },
  };
  return NextResponse.json({ transcript, telemetry: t });
}

function sttSnippet(req: Req): string {
  return `from openai import OpenAI

client = OpenAI(
    api_key="<DO_INFERENCE_KEY>",
    base_url="https://inference.do-ai.run/v1",
)

with open("speech.wav", "rb") as f:
    resp = client.audio.transcriptions.create(
        model=${JSON.stringify(req.model)},
        file=f,
    )
print(resp.text)
`;
}

/** Simulate transcription error: drop punctuation, randomly swap a vowel. */
function mockDegrade(text: string): string {
  const punctStripped = text.replace(/[.,;:!?]/g, "");
  // 10% chance per word to drop a trailing letter
  return punctStripped
    .split(/\s+/)
    .map((w) => (Math.random() < 0.08 && w.length > 3 ? w.slice(0, -1) : w))
    .join(" ");
}
