/**
 * Vision proxy (spec §8.2 grader + §9.1 photo wall). Accepts a chat message
 * array where one message has image content; returns the model's text content
 * (potentially JSON) plus Telemetry.
 */

import { NextRequest, NextResponse } from "next/server";
import { vision } from "@/lib/inference/client";
import type OpenAI from "openai";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  let body: {
    model: string;
    messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[];
    response_format?: { type: "json_object" | "text" };
  };
  try {
    body = await req.json();
  } catch {
    return new Response("invalid json", { status: 400 });
  }
  if (!body.model || !Array.isArray(body.messages)) {
    return new Response("model + messages required", { status: 400 });
  }

  const result = await vision({
    model: body.model,
    messages: body.messages,
    response_format: body.response_format,
  });
  return NextResponse.json(result);
}
