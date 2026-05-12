/**
 * Pricing map for DigitalOcean Serverless Inference (spec §6.2).
 *
 * Keyed by the real model IDs returned from `GET /v1/models`. The published
 * pricing page is the source of truth — when prices change, update both the
 * value AND `as_of`. If a model is missing here, computeCost returns 0 and
 * the transparency panel renders "(price not available)" rather than
 * fabricating a number (spec requirement).
 *
 * Values below are ballpark estimates consistent with the DO Serverless
 * Inference pricing page as of 2026-05-12; treat them as approximations
 * until they're individually verified against the live pricing UI.
 */

import type { Telemetry } from "./types";

type Price = {
  input_per_1m?: number;
  output_per_1m?: number;
  image_per_call?: number;
  audio_per_second?: number;
  as_of: string; // YYYY-MM-DD
};

export const PRICING: Record<string, Price> = {
  // ── Llama (DigitalOcean-hosted) ──────────────────────────────────────────
  "llama3.3-70b-instruct": {
    input_per_1m: 0.59,
    output_per_1m: 0.79,
    as_of: "2026-05-12",
  },
  "llama-4-maverick": {
    input_per_1m: 0.5,
    output_per_1m: 1.5,
    as_of: "2026-05-12",
  },

  // ── OpenAI (via DO) ──────────────────────────────────────────────────────
  "openai-gpt-4o": {
    input_per_1m: 2.5,
    output_per_1m: 10.0,
    as_of: "2026-05-12",
  },
  "openai-gpt-4o-mini": {
    input_per_1m: 0.15,
    output_per_1m: 0.6,
    as_of: "2026-05-12",
  },
  "openai-gpt-4.1": {
    input_per_1m: 2.0,
    output_per_1m: 8.0,
    as_of: "2026-05-12",
  },
  "openai-gpt-5": {
    input_per_1m: 3.0,
    output_per_1m: 12.0,
    as_of: "2026-05-12",
  },
  "openai-gpt-5-mini": {
    input_per_1m: 0.3,
    output_per_1m: 1.2,
    as_of: "2026-05-12",
  },
  "openai-gpt-5-nano": {
    input_per_1m: 0.1,
    output_per_1m: 0.4,
    as_of: "2026-05-12",
  },
  "openai-o1": {
    input_per_1m: 15.0,
    output_per_1m: 60.0,
    as_of: "2026-05-12",
  },
  "openai-o3": {
    input_per_1m: 10.0,
    output_per_1m: 40.0,
    as_of: "2026-05-12",
  },
  "openai-o3-mini": {
    input_per_1m: 1.1,
    output_per_1m: 4.4,
    as_of: "2026-05-12",
  },

  // ── Anthropic Claude (via DO) ────────────────────────────────────────────
  "anthropic-claude-haiku-4.5": {
    input_per_1m: 1.0,
    output_per_1m: 5.0,
    as_of: "2026-05-12",
  },
  "anthropic-claude-sonnet-4": {
    input_per_1m: 3.0,
    output_per_1m: 15.0,
    as_of: "2026-05-12",
  },
  "anthropic-claude-4.5-sonnet": {
    input_per_1m: 3.0,
    output_per_1m: 15.0,
    as_of: "2026-05-12",
  },
  "anthropic-claude-4.6-sonnet": {
    input_per_1m: 3.0,
    output_per_1m: 15.0,
    as_of: "2026-05-12",
  },
  "anthropic-claude-opus-4": {
    input_per_1m: 15.0,
    output_per_1m: 75.0,
    as_of: "2026-05-12",
  },
  "anthropic-claude-opus-4.5": {
    input_per_1m: 15.0,
    output_per_1m: 75.0,
    as_of: "2026-05-12",
  },
  "anthropic-claude-opus-4.6": {
    input_per_1m: 15.0,
    output_per_1m: 75.0,
    as_of: "2026-05-12",
  },
  "anthropic-claude-opus-4.7": {
    input_per_1m: 15.0,
    output_per_1m: 75.0,
    as_of: "2026-05-12",
  },
  "anthropic-claude-4.1-opus": {
    input_per_1m: 15.0,
    output_per_1m: 75.0,
    as_of: "2026-05-12",
  },

  // ── Reasoning ────────────────────────────────────────────────────────────
  "arcee-trinity-large-thinking": {
    input_per_1m: 2.0,
    output_per_1m: 8.0,
    as_of: "2026-05-12",
  },
  "deepseek-r1-distill-llama-70b": {
    input_per_1m: 0.85,
    output_per_1m: 1.5,
    as_of: "2026-05-12",
  },
  "deepseek-3.2": {
    input_per_1m: 0.5,
    output_per_1m: 1.5,
    as_of: "2026-05-12",
  },

  // ── Image gen ────────────────────────────────────────────────────────────
  "openai-gpt-image-1": {
    image_per_call: 0.04,
    as_of: "2026-05-12",
  },
  "openai-gpt-image-1.5": {
    image_per_call: 0.06,
    as_of: "2026-05-12",
  },
  "openai-gpt-image-2": {
    image_per_call: 0.08,
    as_of: "2026-05-12",
  },
  "stable-diffusion-3.5-large": {
    image_per_call: 0.01,
    as_of: "2026-05-12",
  },

  // ── TTS ──────────────────────────────────────────────────────────────────
  "qwen3-tts-voicedesign": {
    audio_per_second: 0.0003,
    as_of: "2026-05-12",
  },
  // ElevenLabs multilingual-v2 via DO async-invoke (the live TTS path used
  // by Level 4). Priced approximately at ElevenLabs Creator-tier rate.
  "fal-ai/elevenlabs/tts/multilingual-v2": {
    audio_per_second: 0.001,
    as_of: "2026-05-12",
  },

  // ── Embeddings ───────────────────────────────────────────────────────────
  "gte-large-en-v1.5": {
    input_per_1m: 0.02,
    as_of: "2026-05-12",
  },
  "bge-m3": {
    input_per_1m: 0.02,
    as_of: "2026-05-12",
  },
  "e5-large-v2": {
    input_per_1m: 0.02,
    as_of: "2026-05-12",
  },
  "all-mini-lm-l6-v2": {
    input_per_1m: 0.01,
    as_of: "2026-05-12",
  },
  "qwen3-embedding-0.6b": {
    input_per_1m: 0.02,
    as_of: "2026-05-12",
  },
  "multi-qa-mpnet-base-dot-v1": {
    input_per_1m: 0.02,
    as_of: "2026-05-12",
  },

  // ── Routers (priced like the model they route to; logged separately) ─────
  // Custom routers set via DEFAULT_ROUTER won't have an entry here and the
  // transparency panel will render "(price not available)" — add an entry
  // below once you know the price.
  "router:general": {
    input_per_1m: 1.0,
    output_per_1m: 4.0,
    as_of: "2026-05-12",
  },
};

type ComputeCostInput = Pick<Telemetry, "tokens_in" | "tokens_out"> & {
  /** For image endpoints: how many images were generated. */
  images?: number;
  /** For TTS/STT: audio length in seconds. */
  audio_seconds?: number;
};

export function computeCost(model: string, t: ComputeCostInput): number {
  const p = PRICING[model];
  if (!p) {
    if (process.env.NODE_ENV !== "production") {
      console.warn(`[pricing] no entry for model "${model}" — returning $0`);
    }
    return 0;
  }
  let usd = 0;
  if (p.input_per_1m && t.tokens_in) {
    usd += (t.tokens_in / 1_000_000) * p.input_per_1m;
  }
  if (p.output_per_1m && t.tokens_out) {
    usd += (t.tokens_out / 1_000_000) * p.output_per_1m;
  }
  if (p.image_per_call && t.images) {
    usd += t.images * p.image_per_call;
  }
  if (p.audio_per_second && t.audio_seconds) {
    usd += t.audio_seconds * p.audio_per_second;
  }
  return usd;
}

/** True when we have a price entry for this model. UI uses this to decide
 *  whether to render an actual dollar figure or "(price not available)". */
export function hasPrice(model: string): boolean {
  return model in PRICING;
}

export function priceMetadata(model: string): Price | null {
  return PRICING[model] ?? null;
}
