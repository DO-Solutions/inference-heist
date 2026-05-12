/**
 * Text-to-speech via DigitalOcean Serverless Inference's async-invoke
 * endpoint (the fal-ai bridge). Two-phase:
 *
 *   1. POST /v1/async-invoke with model_id + input.{text, voice} →
 *      returns {request_id, status: "QUEUED"}.
 *   2. GET  /v1/async-invoke/{request_id} (polled every 500ms, ~15s timeout)
 *      until status === "COMPLETED", which exposes output.audio.url —
 *      an MP3 hosted on fal's media CDN.
 *   3. Fetch the MP3 bytes, base64-encode, return alongside the Telemetry
 *      object.
 *
 * The audio is REAL ElevenLabs multilingual-v2 synthesis through DO's
 * serverless inference. The player hears actual voice output. No stubs.
 */

import { NextRequest, NextResponse } from "next/server";
import { computeCost } from "@/lib/inference/pricing";
import { isMockMode } from "@/lib/inference/client";
import type { Telemetry } from "@/lib/inference/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Req = {
  /** Defaults to fal-ai/elevenlabs/tts/multilingual-v2 if omitted. */
  model?: string;
  /** ElevenLabs voice name or ID (e.g. "Brian", "Daniel", "Sarah"). */
  voice?: string;
  text: string;
};

const TTS_MODEL = "fal-ai/elevenlabs/tts/multilingual-v2";
const BASE_URL = process.env.DO_INFERENCE_BASE_URL ?? "https://inference.do-ai.run/v1";
const POLL_INTERVAL_MS = 500;
const POLL_TIMEOUT_MS = 30_000;

export async function POST(req: NextRequest) {
  let body: Req;
  try {
    body = (await req.json()) as Req;
  } catch {
    return new Response("invalid json", { status: 400 });
  }
  if (!body.text) {
    return new Response("text required", { status: 400 });
  }

  const startedAt = performance.now();
  const model = body.model ?? TTS_MODEL;

  // ── Mock fallback (no key / explicit mock) ────────────────────────────
  if (isMockMode()) {
    const audioSeconds = Math.max(1, body.text.length / 14);
    const audioB64 = mockSilenceWav(audioSeconds);
    return NextResponse.json({
      audio_b64: audioB64,
      mime_type: "audio/wav",
      is_stub: true,
      telemetry: stubTelemetry(model, body, startedAt, audioSeconds),
    });
  }

  // ── Real DO async-invoke path ─────────────────────────────────────────
  const requestBody = {
    model_id: model,
    input: {
      text: body.text,
      ...(body.voice ? { voice: body.voice } : {}),
    },
  };

  try {
    // (1) Submit
    const submitRes = await fetch(`${BASE_URL}/async-invoke`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.DO_INFERENCE_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(requestBody),
    });
    if (!submitRes.ok) {
      const text = await submitRes.text();
      throw new Error(`async-invoke submit ${submitRes.status}: ${text.slice(0, 300)}`);
    }
    const submitJson = (await submitRes.json()) as {
      request_id: string;
      status: string;
    };
    const requestId = submitJson.request_id;

    // (2) Poll
    const deadline = Date.now() + POLL_TIMEOUT_MS;
    let final: AsyncInvokeResult | null = null;
    while (Date.now() < deadline) {
      await sleep(POLL_INTERVAL_MS);
      const pollRes = await fetch(`${BASE_URL}/async-invoke/${requestId}`, {
        headers: { Authorization: `Bearer ${process.env.DO_INFERENCE_KEY}` },
      });
      if (!pollRes.ok) {
        const text = await pollRes.text();
        throw new Error(`async-invoke poll ${pollRes.status}: ${text.slice(0, 300)}`);
      }
      const pollJson = (await pollRes.json()) as AsyncInvokeResult;
      if (pollJson.status === "COMPLETED") {
        final = pollJson;
        break;
      }
      if (pollJson.status === "FAILED") {
        throw new Error(
          `async-invoke FAILED: ${JSON.stringify(pollJson.error ?? pollJson).slice(0, 300)}`
        );
      }
    }
    if (!final) {
      throw new Error(`async-invoke timed out after ${POLL_TIMEOUT_MS / 1000}s`);
    }

    // (3) Fetch the rendered audio
    const audioUrl = final.output?.audio?.url;
    const mimeType = final.output?.audio?.content_type ?? "audio/mpeg";
    if (!audioUrl) {
      throw new Error("async-invoke completed but no audio.url in output");
    }
    const audioRes = await fetch(audioUrl);
    if (!audioRes.ok) {
      throw new Error(`fetching audio asset ${audioRes.status}`);
    }
    const audioBuf = Buffer.from(await audioRes.arrayBuffer());
    const audioB64 = audioBuf.toString("base64");

    // Estimate duration for cost calc — content-length / bitrate ≈ seconds.
    // ElevenLabs multilingual-v2 outputs 128kbps mp3 → 16KB/sec.
    const audioSeconds = Math.max(1, audioBuf.byteLength / 16_000);

    const telemetry: Telemetry = {
      model,
      endpoint: "async-invoke[tts]",
      latency_ms: Math.round(performance.now() - startedAt),
      tokens_in: 0,
      tokens_out: 0,
      cost_usd: computeCost(model, {
        tokens_in: 0,
        tokens_out: 0,
        audio_seconds: audioSeconds,
      }),
      request_snippet: ttsSnippet(model, body),
      raw_request: requestBody,
      raw_response: {
        request_id: requestId,
        status: final.status,
        audio_bytes: audioBuf.byteLength,
        audio_seconds: audioSeconds,
        audio_url_origin: new URL(audioUrl).origin,
        content_type: mimeType,
      },
    };

    return NextResponse.json({
      audio_b64: audioB64,
      mime_type: mimeType,
      is_stub: false,
      telemetry,
    });
  } catch (e) {
    console.error("[tts] async-invoke failed:", e);
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : String(e) }),
      { status: 502, headers: { "Content-Type": "application/json" } }
    );
  }
}

// ─── helpers ──────────────────────────────────────────────────────────────

type AsyncInvokeResult = {
  request_id: string;
  status: "QUEUED" | "IN_PROGRESS" | "COMPLETED" | "FAILED";
  output?: {
    audio?: {
      content_type?: string;
      file_name?: string;
      file_size?: number;
      url?: string;
    };
  };
  error?: unknown;
};

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function ttsSnippet(model: string, req: Req): string {
  const voiceLine = req.voice
    ? `, "voice": ${JSON.stringify(req.voice)}`
    : "";
  return `# DigitalOcean Serverless Inference — async TTS via async-invoke
import os, time, base64
import httpx

DO_KEY = os.environ["DO_INFERENCE_KEY"]
BASE = "https://inference.do-ai.run/v1"
HEADERS = {"Authorization": f"Bearer {DO_KEY}", "Content-Type": "application/json"}

# 1. Submit
r = httpx.post(f"{BASE}/async-invoke", headers=HEADERS, json={
    "model_id": ${JSON.stringify(model)},
    "input": {"text": ${JSON.stringify(req.text)}${voiceLine}},
})
request_id = r.json()["request_id"]

# 2. Poll until COMPLETED
while True:
    time.sleep(0.5)
    r = httpx.get(f"{BASE}/async-invoke/{request_id}", headers=HEADERS)
    data = r.json()
    if data["status"] == "COMPLETED": break
    if data["status"] == "FAILED": raise RuntimeError(data.get("error"))

# 3. Fetch the rendered audio
audio_url = data["output"]["audio"]["url"]
audio = httpx.get(audio_url).content
with open("out.mp3", "wb") as f: f.write(audio)
`;
}

// Stub WAV used only in mock mode (no DO_INFERENCE_KEY).
function mockSilenceWav(seconds: number): string {
  const sampleRate = 8000;
  const dataLength = Math.floor(seconds * sampleRate);
  const buffer = new ArrayBuffer(44 + dataLength);
  const v = new DataView(buffer);
  writeAscii(v, 0, "RIFF");
  v.setUint32(4, 36 + dataLength, true);
  writeAscii(v, 8, "WAVE");
  writeAscii(v, 12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate, true);
  v.setUint16(32, 1, true);
  v.setUint16(34, 8, true);
  writeAscii(v, 36, "data");
  v.setUint32(40, dataLength, true);
  new Uint8Array(buffer, 44).fill(128);
  return Buffer.from(buffer).toString("base64");
}

function writeAscii(v: DataView, offset: number, s: string) {
  for (let i = 0; i < s.length; i++) v.setUint8(offset + i, s.charCodeAt(i));
}

function stubTelemetry(
  model: string,
  body: Req,
  startedAt: number,
  audioSeconds: number
): Telemetry {
  return {
    model,
    endpoint: "async-invoke[tts][stub]",
    latency_ms: Math.round(performance.now() - startedAt + 100),
    tokens_in: 0,
    tokens_out: 0,
    cost_usd: 0,
    request_snippet: ttsSnippet(model, body),
    raw_request: { model_id: model, input: { text: body.text, voice: body.voice } },
    raw_response: { mockedAudioSeconds: audioSeconds, note: "mock mode — no DO_INFERENCE_KEY" },
  };
}
