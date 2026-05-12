/**
 * Generate the six Level 2 (Photo Wall) suspect portraits once and save them
 * as PNGs in public/levels/2/. Run with:
 *
 *   npm run seed-level2
 *
 * Cost: 6 × $0.04 = $0.24 (gpt-image-1, 1024×1024) — one-time.
 *
 * Why this is a setup script and not a per-game call: generating six images
 * inside the game would take ~3 minutes per run and burn ~$0.24 per player.
 * Doing it once at setup keeps the level fast for every subsequent player and
 * makes the game playable with no API spend per session.
 */

import { config } from "dotenv";
import { existsSync } from "fs";
import { mkdir, writeFile } from "fs/promises";
import { join, resolve } from "path";
import OpenAI from "openai";

config({ path: ".env.local" });
config({ path: ".env" });

type Portrait = { id: string; prompt: string };

// IDs must match LEVEL2_PHOTOS in lib/game/levels/level2.ts. Prompts describe
// the same person each id stands for, in a consistent noir style so the wall
// of six feels like one set.
const PORTRAITS: Portrait[] = [
  {
    id: "alpha",
    prompt:
      "Noir-style photographic portrait, square crop, dark moody background, dim teal-rim lighting. A stern figure in a dark coat with gold-rimmed glasses, head and shoulders, looking directly at camera. Cinematic, high contrast, subtle film grain. Not identifiable as any real person.",
  },
  {
    id: "bravo",
    prompt:
      "Noir-style photographic portrait, square crop, dark moody background, dim teal-rim lighting. A young person in a leather jacket with a high undercut, smirking confidently, head and shoulders. Cinematic, high contrast, subtle film grain. Not identifiable as any real person.",
  },
  {
    id: "charlie",
    prompt:
      "Noir-style photographic portrait, square crop, dark moody background, dim teal-rim lighting. An older bearded figure wearing a plaid scarf, kind eyes, gentle expression, head and shoulders. Cinematic, high contrast, subtle film grain. Not identifiable as any real person.",
  },
  {
    id: "delta",
    prompt:
      "Noir-style photographic portrait, square crop, dark moody background, dim teal-rim lighting. A tall figure in a sharp charcoal suit, tortoiseshell glasses, severe bun, head and shoulders, the look of a high-ranking executive who knows the building. Cinematic, high contrast, subtle film grain. Not identifiable as any real person.",
  },
  {
    id: "echo",
    prompt:
      "Noir-style photographic portrait, square crop, dark moody background, dim teal-rim lighting. A figure with short cropped hair, wearing a hoodie with over-ear headphones draped around the neck, head and shoulders. Cinematic, high contrast, subtle film grain. Not identifiable as any real person.",
  },
  {
    id: "foxtrot",
    prompt:
      "Noir-style photographic portrait, square crop, dark moody background, dim teal-rim lighting. A figure with wavy shoulder-length hair, denim jacket, oversized scarf, distant pensive gaze, head and shoulders. Cinematic, high contrast, subtle film grain. Not identifiable as any real person.",
  },
];

async function main() {
  if (!process.env.DO_INFERENCE_KEY) {
    console.error("[seed-level2] DO_INFERENCE_KEY is not set — aborting.");
    process.exit(1);
  }

  const force = process.argv.includes("--force");
  const dir = resolve(process.cwd(), "public", "levels", "2");
  await mkdir(dir, { recursive: true });

  const client = new OpenAI({
    apiKey: process.env.DO_INFERENCE_KEY,
    baseURL:
      process.env.DO_INFERENCE_BASE_URL ?? "https://inference.do-ai.run/v1",
  });

  await Promise.all(
    PORTRAITS.map(async (p) => {
      const out = join(dir, `${p.id}.png`);
      if (!force && existsSync(out)) {
        console.log(`[seed-level2] ${p.id}.png already exists — skipping (pass --force to regenerate)`);
        return;
      }
      const startedAt = Date.now();
      console.log(`[seed-level2] generating ${p.id} …`);
      try {
        const resp = await client.images.generate({
          model: "openai-gpt-image-1",
          prompt: p.prompt,
          size: "1024x1024",
        });
        const b64 = resp.data?.[0]?.b64_json;
        if (!b64) {
          throw new Error(`no b64_json in response for ${p.id}`);
        }
        await writeFile(out, Buffer.from(b64, "base64"));
        console.log(
          `[seed-level2] wrote ${out} (${Math.round((Date.now() - startedAt) / 1000)}s)`
        );
      } catch (e) {
        console.error(
          `[seed-level2] FAILED ${p.id}:`,
          e instanceof Error ? e.message : e
        );
        throw e;
      }
    })
  );

  console.log("\n[seed-level2] done · 6 portraits in public/levels/2/");
  console.log("[seed-level2] approximate spend: $0.24 (6 × $0.04 at gpt-image-1)");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
