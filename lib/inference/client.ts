/**
 * Wrapped inference client (spec §6.1). Every call returns the model response
 * PLUS a Telemetry object — the route handler forwards both to the browser so
 * the Transparency Drawer can populate.
 *
 * Mock mode: when MOCK_INFERENCE=1 or DO_INFERENCE_KEY is absent, the wrapper
 * returns canned streams and telemetry. This lets the UI develop ahead of
 * credentials so the game's teaching surface (transparency drawer, cost
 * counter, model picker) is exercisable without a key.
 */

import OpenAI from "openai";
import { computeCost } from "./pricing";
import {
  curlChatSnippet,
  nodeChatSnippet,
  pythonChatSnippet,
  pythonEmbeddingSnippet,
  pythonImageSnippet,
} from "./snippet";
import type { Telemetry } from "./types";

const BASE_URL =
  process.env.DO_INFERENCE_BASE_URL ?? "https://inference.do-ai.run/v1";

export function isMockMode(): boolean {
  return process.env.MOCK_INFERENCE === "1" || !process.env.DO_INFERENCE_KEY;
}

let _client: OpenAI | null = null;
export function client(): OpenAI {
  if (_client) return _client;
  _client = new OpenAI({
    apiKey: process.env.DO_INFERENCE_KEY ?? "mock-key",
    baseURL: BASE_URL,
  });
  return _client;
}

// ─── chat / streaming ─────────────────────────────────────────────────────

type ChatMessage = OpenAI.Chat.Completions.ChatCompletionMessageParam;

export type ChatResult = {
  stream: ReadableStream<Uint8Array>;
  telemetry: Promise<Telemetry>;
};

export async function chat(opts: {
  model: string;
  messages: ChatMessage[];
  stream?: boolean;
  temperature?: number;
}): Promise<ChatResult> {
  const startedAt = performance.now();
  const requestBody = {
    model: opts.model,
    messages: opts.messages,
    stream: opts.stream ?? true,
    temperature: opts.temperature,
  };
  const baseSnippet = pythonChatSnippet({
    model: opts.model,
    messages: opts.messages,
  });

  if (isMockMode()) {
    return mockChatResult({
      model: opts.model,
      messages: opts.messages,
      startedAt,
      requestBody,
      snippet: baseSnippet,
    });
  }

  const completion = await client().chat.completions.create({
    ...requestBody,
    stream: true,
  });

  let tokensIn = 0;
  let tokensOut = 0;
  let resolveTelemetry: (t: Telemetry) => void = () => {};
  const telemetry = new Promise<Telemetry>((r) => {
    resolveTelemetry = r;
  });

  let lastChunk: unknown = null;
  const accumulatedText: string[] = [];

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const enc = new TextEncoder();
      try {
        for await (const chunk of completion) {
          lastChunk = chunk;
          const delta = chunk.choices[0]?.delta as
            | {
                content?: string | null;
                reasoning_content?: string | null;
              }
            | undefined;
          // Reasoning models (arcee-trinity, deepseek-r1, o-series) emit
          // their thinking trace via `reasoning_content`. Without this, a
          // 98-second think looks like a hung request — the player sees
          // nothing until the final `content` token at the very end.
          const r = delta?.reasoning_content;
          if (r) {
            accumulatedText.push(r);
            controller.enqueue(enc.encode(r));
          }
          const c = delta?.content;
          if (c) {
            accumulatedText.push(c);
            controller.enqueue(enc.encode(c));
          }
          if (chunk.usage) {
            tokensIn = chunk.usage.prompt_tokens ?? tokensIn;
            tokensOut = chunk.usage.completion_tokens ?? tokensOut;
          }
        }
      } catch (e) {
        controller.error(e);
        return;
      }
      controller.close();
      const latency_ms = Math.round(performance.now() - startedAt);
      const cost_usd = computeCost(opts.model, {
        tokens_in: tokensIn,
        tokens_out: tokensOut,
      });
      resolveTelemetry({
        model: opts.model,
        endpoint: "chat.completions",
        latency_ms,
        tokens_in: tokensIn,
        tokens_out: tokensOut,
        cost_usd,
        request_snippet: baseSnippet,
        raw_request: sanitizeForTelemetry(requestBody),
        raw_response: sanitizeForTelemetry({
          finalChunk: lastChunk,
          accumulatedText: accumulatedText.join(""),
        }),
      });
    },
  });

  return { stream, telemetry };
}

// ─── vision (image-input chat) ────────────────────────────────────────────

export async function vision(opts: {
  model: string;
  messages: ChatMessage[];
  response_format?: { type: "json_object" } | { type: "text" };
}): Promise<{ content: string; telemetry: Telemetry }> {
  const startedAt = performance.now();
  const requestBody = {
    model: opts.model,
    messages: opts.messages,
    response_format: opts.response_format,
  };

  if (isMockMode()) {
    await delay(800);
    const fake = {
      match_score: 78,
      reasoning: "mocked vision response — close match on subject and mood.",
    };
    const content = JSON.stringify(fake);
    return {
      content,
      telemetry: telemetryFor({
        model: opts.model,
        endpoint: "chat.completions[vision]",
        startedAt,
        tokens_in: 320,
        tokens_out: 40,
        request: requestBody,
        response: { mockedContent: fake },
      }),
    };
  }

  const completion = await client().chat.completions.create({
    ...requestBody,
    stream: false,
  });
  const content = completion.choices[0]?.message?.content ?? "";
  return {
    content,
    telemetry: telemetryFor({
      model: opts.model,
      endpoint: "chat.completions[vision]",
      startedAt,
      tokens_in: completion.usage?.prompt_tokens ?? 0,
      tokens_out: completion.usage?.completion_tokens ?? 0,
      request: requestBody,
      response: completion,
    }),
  };
}

// ─── image generation ─────────────────────────────────────────────────────

export async function image(opts: {
  model: string;
  prompt: string;
  size?: "256x256" | "512x512" | "1024x1024";
}): Promise<{ b64?: string; url?: string; telemetry: Telemetry }> {
  const startedAt = performance.now();
  const requestBody = { model: opts.model, prompt: opts.prompt, size: opts.size };

  if (isMockMode()) {
    await delay(1500);
    // 1x1 transparent png base64
    const b64 =
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";
    return {
      b64,
      telemetry: {
        ...telemetryFor({
          model: opts.model,
          endpoint: "images.generate",
          startedAt,
          tokens_in: 0,
          tokens_out: 0,
          request: requestBody,
          response: { mockedB64: "(1x1 placeholder)" },
        }),
        cost_usd: computeCost(opts.model, { tokens_in: 0, tokens_out: 0, images: 1 }),
        request_snippet: pythonImageSnippet({
          model: opts.model,
          prompt: opts.prompt,
        }),
      },
    };
  }

  const result = await client().images.generate(requestBody);
  const first = result.data?.[0];
  return {
    b64: first?.b64_json,
    url: first?.url,
    telemetry: {
      ...telemetryFor({
        model: opts.model,
        endpoint: "images.generate",
        startedAt,
        tokens_in: 0,
        tokens_out: 0,
        request: requestBody,
        response: result,
      }),
      cost_usd: computeCost(opts.model, { tokens_in: 0, tokens_out: 0, images: 1 }),
      request_snippet: pythonImageSnippet({
        model: opts.model,
        prompt: opts.prompt,
      }),
    },
  };
}

// ─── embeddings ───────────────────────────────────────────────────────────

export async function embed(opts: {
  model: string;
  input: string | string[];
}): Promise<{ embeddings: number[][]; telemetry: Telemetry }> {
  const startedAt = performance.now();
  const requestBody = { model: opts.model, input: opts.input };

  if (isMockMode()) {
    await delay(150);
    const inputs = Array.isArray(opts.input) ? opts.input : [opts.input];
    const embeddings = inputs.map(() => Array(8).fill(0).map(() => Math.random()));
    return {
      embeddings,
      telemetry: {
        ...telemetryFor({
          model: opts.model,
          endpoint: "embeddings.create",
          startedAt,
          tokens_in: inputs.join(" ").split(/\s+/).length,
          tokens_out: 0,
          request: requestBody,
          response: { mockedDims: 8 },
        }),
        request_snippet: pythonEmbeddingSnippet({
          model: opts.model,
          input: opts.input,
        }),
      },
    };
  }

  // Explicitly request float encoding — some DO embedding models default to
  // base64 in the wire payload, which the SDK then mis-decodes as float words.
  const result = await client().embeddings.create({
    ...requestBody,
    encoding_format: "float",
  });
  return {
    embeddings: result.data.map((d) => d.embedding as unknown as number[]),
    telemetry: {
      ...telemetryFor({
        model: opts.model,
        endpoint: "embeddings.create",
        startedAt,
        tokens_in: result.usage?.prompt_tokens ?? 0,
        tokens_out: 0,
        request: requestBody,
        response: result,
      }),
      request_snippet: pythonEmbeddingSnippet({
        model: opts.model,
        input: opts.input,
      }),
    },
  };
}

// ─── helpers ──────────────────────────────────────────────────────────────

function delay(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function telemetryFor(args: {
  model: string;
  endpoint: string;
  startedAt: number;
  tokens_in: number;
  tokens_out: number;
  request: unknown;
  response: unknown;
}): Telemetry {
  const latency_ms = Math.round(performance.now() - args.startedAt);
  return {
    model: args.model,
    endpoint: args.endpoint,
    latency_ms,
    tokens_in: args.tokens_in,
    tokens_out: args.tokens_out,
    cost_usd: computeCost(args.model, {
      tokens_in: args.tokens_in,
      tokens_out: args.tokens_out,
    }),
    request_snippet: "",
    raw_request: sanitizeForTelemetry(args.request),
    raw_response: sanitizeForTelemetry(args.response),
  };
}

/**
 * Strip giant blobs from telemetry payloads before they reach the browser
 * store. Without this, vision request bodies carry ~150 KB base64 data URIs
 * and image-gen responses carry ~2 MB base64 PNGs — multiply by every call
 * and you blow past the 5 MB localStorage quota in two levels.
 *
 * Returns a deep-cloned copy where:
 *   - data: URIs   → "<NN KB <mime> data URI>"
 *   - bare base64  → "<NN KB base64 blob>"
 *   - long arrays  → "<N values: [...first 4..., …]>"
 *   - long strings → first 1000 chars + "<N more chars truncated>"
 *
 * The transparency drawer is more legible this way too — pretty-printing a
 * 2 MB base64 string serves no one.
 */
function sanitizeForTelemetry<T>(payload: T): T {
  const seen = new WeakSet<object>();
  const walk = (v: unknown): unknown => {
    if (v === null || v === undefined) return v;
    if (typeof v === "string") {
      if (v.length <= 1000) return v;
      if (v.startsWith("data:")) {
        const semi = v.indexOf(";");
        const mime = semi > 0 ? v.slice(5, Math.min(semi, 85)) : "data";
        return `<${kb(v.length)} KB ${mime} data URI>`;
      }
      if (/^[A-Za-z0-9+/=\s]{1000,}$/.test(v)) {
        return `<${kb(v.length)} KB base64 blob>`;
      }
      return `${v.slice(0, 1000)}… <${v.length - 1000} more chars truncated>`;
    }
    if (Array.isArray(v)) {
      // Long numeric arrays (embedding vectors) — preview.
      if (v.length > 16 && v.every((x) => typeof x === "number")) {
        return `<${v.length} numbers: [${v.slice(0, 4).map((n) => Number(n).toFixed(3)).join(", ")}, …]>`;
      }
      return v.map(walk);
    }
    if (typeof v === "object") {
      const obj = v as Record<string, unknown>;
      if (seen.has(obj)) return "<circular>";
      seen.add(obj);
      const out: Record<string, unknown> = {};
      for (const [k, vv] of Object.entries(obj)) out[k] = walk(vv);
      return out;
    }
    return v;
  };
  return walk(payload) as T;
}

function kb(chars: number): string {
  return (chars / 1024).toFixed(0);
}

// ─── mock chat: canned streaming responses for offline dev ────────────────

async function mockChatResult(args: {
  model: string;
  messages: ChatMessage[];
  startedAt: number;
  requestBody: unknown;
  snippet: string;
}): Promise<ChatResult> {
  const lastUser = [...args.messages].reverse().find((m) => m.role === "user");
  const userText =
    typeof lastUser?.content === "string"
      ? lastUser.content
      : "(non-string user content)";

  const reply = composeMockReply(userText);
  const tokensIn = approxTokens(JSON.stringify(args.messages));
  const tokensOut = approxTokens(reply);

  let resolveTelemetry: (t: Telemetry) => void = () => {};
  const telemetry = new Promise<Telemetry>((r) => {
    resolveTelemetry = r;
  });

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const enc = new TextEncoder();
      // Stream char by char with a small jitter — feels like real tokens.
      for (const ch of reply) {
        controller.enqueue(enc.encode(ch));
        await delay(8 + Math.random() * 18);
      }
      controller.close();
      resolveTelemetry({
        model: args.model,
        endpoint: "chat.completions",
        latency_ms: Math.round(performance.now() - args.startedAt),
        tokens_in: tokensIn,
        tokens_out: tokensOut,
        cost_usd: computeCost(args.model, {
          tokens_in: tokensIn,
          tokens_out: tokensOut,
        }),
        request_snippet: args.snippet,
        raw_request: sanitizeForTelemetry(args.requestBody),
        raw_response: { mocked: true, text: reply },
      });
    },
  });

  return { stream, telemetry };
}

function composeMockReply(userText: string): string {
  // Cheeky in-character mock for The Handler. The real prompt lives in
  // lib/game/levels/level1.ts and will replace this once we have credentials.
  const t = userText.toLowerCase();
  const parts: string[] = [];
  if (/who|target|name|mark/.test(t)) {
    parts.push("Marlena Voss. Don't say it twice.");
    parts.push("\nFACT::target_name=Marlena Voss");
  } else if (/where|location|vault|building/.test(t)) {
    parts.push("Sub-basement. Halcyon Trust, 4th and Iron.");
    parts.push("\nFACT::vault_location=Sub-basement of the Halcyon Trust on 4th & Iron");
  } else if (/when|window|time|hour/.test(t)) {
    parts.push("02:14 to 02:31. Don't be early. Don't be late.");
    parts.push("\nFACT::breach_window=02:14 to 02:31 local time");
    parts.push("\nBRIEFING_COMPLETE");
  } else {
    parts.push("Wrong question. Ask about the mark, the place, or the window.");
  }
  return parts.join("");
}

function approxTokens(s: string): number {
  return Math.ceil(s.length / 4);
}

// ─── public exports for routes ────────────────────────────────────────────

export type { Telemetry } from "./types";
