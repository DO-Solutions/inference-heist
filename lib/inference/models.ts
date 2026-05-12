/**
 * Model catalog (spec §6.3). On the server, fetch GET /v1/models from the
 * inference API and cache for 24h. Falls back to a curated shortlist when
 * MOCK_INFERENCE=1 or when the API returns nothing — keeps the ModelPicker
 * usable before credentials are provisioned.
 *
 * Featured shortlist (spec §16 chosen defaults):
 *   - cheap chat:   llama3.3-70b-instruct
 *   - premium chat: openai-gpt-4o
 *   - claude:       anthropic-claude-4.6-sonnet (premium), anthropic-claude-haiku-4.5 (cheap)
 *   - reasoning:    arcee-trinity-large-thinking
 *   - image gen:    openai-gpt-image-1
 *   - tts:          qwen3-tts-voicedesign
 *   - embeddings:   gte-large-en-v1.5
 *   - router:       router:general (override by setting DEFAULT_ROUTER in .env
 *                   to a router id you provisioned in your own DO account —
 *                   that id will be injected into the catalog as featured)
 *
 * Real model IDs verified against GET https://inference.do-ai.run/v1/models
 * on 2026-05-12. When DO ships new models the live catalog API will surface
 * them automatically; the fallback below only matters for mock-mode dev.
 */

import { priceMetadata } from "./pricing";

export type Modality = "chat" | "vision" | "image" | "tts" | "embed" | "reasoning" | "router";

export type CatalogModel = {
  id: string;
  provider: string;
  context_window?: number;
  input_per_1m?: number;
  output_per_1m?: number;
  modalities: ReadonlyArray<Modality>;
  featured?: boolean;
};

const FALLBACK_CATALOG: CatalogModel[] = [
  // ── Cheap default chat ───────────────────────────────────────────────────
  {
    id: "llama3.3-70b-instruct",
    provider: "Meta · DigitalOcean",
    context_window: 128_000,
    modalities: ["chat"],
    featured: true,
  },

  // ── Premium chat (also vision) ───────────────────────────────────────────
  {
    id: "openai-gpt-4o",
    provider: "OpenAI",
    context_window: 128_000,
    modalities: ["chat", "vision"],
    featured: true,
  },
  {
    id: "openai-gpt-4o-mini",
    provider: "OpenAI",
    context_window: 128_000,
    modalities: ["chat", "vision"],
  },

  // ── Anthropic Claude ─────────────────────────────────────────────────────
  {
    id: "anthropic-claude-4.6-sonnet",
    provider: "Anthropic",
    context_window: 200_000,
    modalities: ["chat", "vision"],
    featured: true,
  },
  {
    id: "anthropic-claude-haiku-4.5",
    provider: "Anthropic",
    context_window: 200_000,
    modalities: ["chat", "vision"],
  },
  {
    id: "anthropic-claude-opus-4.7",
    provider: "Anthropic",
    context_window: 200_000,
    modalities: ["chat", "vision"],
  },

  // ── Reasoning models (for The Vault, Level 7) ────────────────────────────
  {
    id: "arcee-trinity-large-thinking",
    provider: "Arcee · DigitalOcean",
    context_window: 128_000,
    modalities: ["chat", "reasoning"],
    featured: true,
  },
  {
    id: "openai-o3-mini",
    provider: "OpenAI",
    context_window: 200_000,
    modalities: ["chat", "reasoning"],
  },
  {
    id: "openai-o3",
    provider: "OpenAI",
    context_window: 200_000,
    modalities: ["chat", "reasoning"],
  },
  {
    id: "deepseek-r1-distill-llama-70b",
    provider: "DeepSeek · DigitalOcean",
    modalities: ["chat", "reasoning"],
  },

  // ── Image generation (Level 3) ───────────────────────────────────────────
  {
    id: "openai-gpt-image-1",
    provider: "OpenAI",
    modalities: ["image"],
    featured: true,
  },
  {
    id: "openai-gpt-image-1.5",
    provider: "OpenAI",
    modalities: ["image"],
  },
  {
    id: "stable-diffusion-3.5-large",
    provider: "Stability · DigitalOcean",
    modalities: ["image"],
  },

  // ── TTS (Level 4) ────────────────────────────────────────────────────────
  // ElevenLabs multilingual-v2 via async-invoke — the working DO TTS path.
  {
    id: "fal-ai/elevenlabs/tts/multilingual-v2",
    provider: "ElevenLabs (via DO fal)",
    modalities: ["tts"],
    featured: true,
  },
  // qwen3 is still in the catalog but the /v1/audio/speech path it expects
  // isn't accepting requests today. Level 4 uses the elevenlabs model above.
  {
    id: "qwen3-tts-voicedesign",
    provider: "Qwen · DigitalOcean",
    context_window: 32_768,
    modalities: ["tts"],
  },

  // ── Embeddings (Level 5) ─────────────────────────────────────────────────
  {
    id: "gte-large-en-v1.5",
    provider: "DigitalOcean",
    modalities: ["embed"],
    featured: true,
  },
  {
    id: "bge-m3",
    provider: "BAAI · DigitalOcean",
    modalities: ["embed"],
  },
  {
    id: "e5-large-v2",
    provider: "DigitalOcean",
    modalities: ["embed"],
  },

  // ── Routers (Level 6 — Switchboard) ──────────────────────────────────────
  // The ids below are the public/default routers. To feature your own router,
  // set DEFAULT_ROUTER=router:<your-id> in .env — getCatalog() will inject it
  // as a featured entry at runtime.
  {
    id: "router:general",
    provider: "DigitalOcean Router",
    modalities: ["chat", "router"],
    featured: true,
  },
  {
    id: "router:software-engineering",
    provider: "DigitalOcean Router",
    modalities: ["chat", "router"],
  },

  // ── Other useful models ──────────────────────────────────────────────────
  {
    id: "openai-gpt-5",
    provider: "OpenAI",
    context_window: 400_000,
    modalities: ["chat", "vision"],
  },
  {
    id: "deepseek-3.2",
    provider: "DeepSeek · DigitalOcean",
    context_window: 128_000,
    modalities: ["chat"],
  },
  {
    id: "kimi-k2.6",
    provider: "Moonshot · DigitalOcean",
    context_window: 262_144,
    modalities: ["chat"],
  },
];

const TTL_MS = 24 * 60 * 60 * 1000;
let cache: { at: number; models: CatalogModel[] } | null = null;

function withPricing(model: Omit<CatalogModel, "input_per_1m" | "output_per_1m">): CatalogModel {
  const meta = priceMetadata(model.id);
  return {
    ...model,
    input_per_1m: meta?.input_per_1m,
    output_per_1m: meta?.output_per_1m,
  };
}

/** If DEFAULT_ROUTER is set, ensure it appears in the catalog as the featured
 *  router. Demotes any other router from `featured`. */
function applyDefaultRouter(models: CatalogModel[]): CatalogModel[] {
  const defaultRouter = process.env.DEFAULT_ROUTER?.trim();
  if (!defaultRouter || !defaultRouter.startsWith("router:")) return models;

  const out = models.map((m) =>
    m.modalities.includes("router") && m.featured ? { ...m, featured: false } : m
  );
  const existing = out.findIndex((m) => m.id === defaultRouter);
  if (existing >= 0) {
    out[existing] = { ...out[existing], featured: true };
    return out;
  }
  out.push(
    withPricing({
      id: defaultRouter,
      provider: "DigitalOcean Router",
      modalities: ["chat", "router"],
      featured: true,
    })
  );
  return out;
}

/** Heuristic: given a raw model id from /v1/models, guess its modalities so
 *  the ModelPicker can filter sensibly even for ids not in our fallback list.
 *
 *  Vision: include any chat model whose name suggests it's multimodal. False
 *  positives are cheap (model just gets text-only requests for chat anyway);
 *  false negatives hide useful models from the vision filter. So err toward
 *  inclusion. */
function inferModalities(id: string): Modality[] {
  const lower = id.toLowerCase();
  const out: Modality[] = [];
  if (lower.startsWith("router:")) return ["chat", "router"];
  if (
    /embedding|bge|gte-|e5-|mpnet|mini-lm|qwen3-embedding|reranker/.test(lower)
  ) {
    return ["embed"];
  }
  if (/image|stable-diffusion|wan2|flux/.test(lower)) return ["image"];
  if (/tts|voicedesign|speech/.test(lower)) return ["tts"];
  out.push("chat");
  // Vision: GPT-4o family, GPT-4.1, GPT-5 family, all Claude, OpenAI
  // reasoning (o1/o3/o-series are multimodal), Nemotron VL, Gemini-style VL,
  // any id with "vision" or "vl" in it.
  if (
    /4o|gpt-4\.1|gpt-5|claude|o1|o3|o4|vl\b|-vl-|vision|nemotron|gemma-4|maverick/.test(
      lower
    )
  ) {
    out.push("vision");
  }
  if (
    /o1|o3|o4|r1|reasoning|thinking|trinity|deepseek-r|distill/.test(lower)
  ) {
    out.push("reasoning");
  }
  return out;
}

export async function getCatalog(): Promise<CatalogModel[]> {
  if (cache && Date.now() - cache.at < TTL_MS) return cache.models;

  if (process.env.MOCK_INFERENCE === "1" || !process.env.DO_INFERENCE_KEY) {
    const models = applyDefaultRouter(FALLBACK_CATALOG.map(withPricing));
    cache = { at: Date.now(), models };
    return models;
  }

  try {
    const res = await fetch(
      `${process.env.DO_INFERENCE_BASE_URL ?? "https://inference.do-ai.run/v1"}/models`,
      {
        headers: { Authorization: `Bearer ${process.env.DO_INFERENCE_KEY}` },
        cache: "no-store",
      }
    );
    if (!res.ok) throw new Error(`models endpoint returned ${res.status}`);
    type ApiModel = {
      id: string;
      owned_by?: string;
      context_length?: number;
      max_output_tokens?: number;
    };
    const json = (await res.json()) as { data?: ApiModel[] };
    const apiList: ApiModel[] = json.data ?? [];

    // Merge: keep fallback metadata (featured flag, friendly provider, modalities)
    // for known IDs; infer modalities from the id for new ones.
    const byId = new Map<string, CatalogModel>(
      FALLBACK_CATALOG.map((m) => [m.id, withPricing(m)])
    );
    for (const m of apiList) {
      if (byId.has(m.id)) {
        // Augment context window from the live API if our fallback didn't have one.
        const existing = byId.get(m.id)!;
        if (!existing.context_window && m.context_length) {
          byId.set(m.id, { ...existing, context_window: m.context_length });
        }
        continue;
      }
      byId.set(
        m.id,
        withPricing({
          id: m.id,
          provider: m.owned_by ?? "DigitalOcean",
          context_window: m.context_length,
          modalities: inferModalities(m.id),
        })
      );
    }
    const models = applyDefaultRouter(Array.from(byId.values()));
    cache = { at: Date.now(), models };
    return models;
  } catch (e) {
    console.warn("[models] catalog fetch failed, using fallback:", e);
    const models = applyDefaultRouter(FALLBACK_CATALOG.map(withPricing));
    cache = { at: Date.now(), models };
    return models;
  }
}

export function featuredModels(catalog: CatalogModel[]): CatalogModel[] {
  return catalog.filter((m) => m.featured);
}

export function clearCatalogCache(): void {
  cache = null;
}
