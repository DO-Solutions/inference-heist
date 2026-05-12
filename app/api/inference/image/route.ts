/**
 * Image generation proxy (spec §8.2). Returns base64 (or URL when Spaces is
 * configured) plus a Telemetry blob. JSON in, JSON out — image gen isn't a
 * stream, so SSE is overkill here.
 */

import { NextRequest, NextResponse } from "next/server";
import { image } from "@/lib/inference/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  let body: { model: string; prompt: string; size?: "256x256" | "512x512" | "1024x1024" };
  try {
    body = await req.json();
  } catch {
    return new Response("invalid json", { status: 400 });
  }
  if (!body.model || !body.prompt) {
    return new Response("model + prompt required", { status: 400 });
  }
  const result = await image(body);
  return NextResponse.json(result);
}
