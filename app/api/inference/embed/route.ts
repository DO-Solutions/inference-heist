/**
 * Embeddings proxy. Used by Level 5's retrieval phase via lib/inference/local-kb.ts
 * when running against a real KB; exposed as an explicit route so the Build Kit
 * can include an embeddings example.
 */

import { NextRequest, NextResponse } from "next/server";
import { embed } from "@/lib/inference/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  let body: { model: string; input: string | string[] };
  try {
    body = await req.json();
  } catch {
    return new Response("invalid json", { status: 400 });
  }
  if (!body.model || body.input == null) {
    return new Response("model + input required", { status: 400 });
  }
  const result = await embed(body);
  // Don't ship full embedding vectors back to the browser — they're large and
  // not actionable for the player.
  return NextResponse.json({
    dims: result.embeddings[0]?.length ?? 0,
    count: result.embeddings.length,
    telemetry: result.telemetry,
  });
}
