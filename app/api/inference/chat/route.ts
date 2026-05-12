/**
 * Streaming chat proxy (spec §8.1 reference impl).
 *
 * Emits Server-Sent Events with two event types:
 *   event: delta       data: <chunk of text>
 *   event: telemetry   data: <Telemetry JSON>
 *
 * The browser consumes the deltas as they arrive and writes the trailing
 * telemetry to the Zustand store so the Transparency Drawer can populate.
 */

import { NextRequest } from "next/server";
import { chat } from "@/lib/inference/client";
import type OpenAI from "openai";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type ChatRequest = {
  model: string;
  messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[];
  temperature?: number;
};

export async function POST(req: NextRequest) {
  let body: ChatRequest;
  try {
    body = (await req.json()) as ChatRequest;
  } catch {
    return new Response("invalid json", { status: 400 });
  }
  if (!body.model || !Array.isArray(body.messages)) {
    return new Response("model + messages required", { status: 400 });
  }

  const { stream, telemetry } = await chat({
    model: body.model,
    messages: body.messages,
    temperature: body.temperature,
    stream: true,
  });

  const encoder = new TextEncoder();
  const sse = new ReadableStream<Uint8Array>({
    async start(controller) {
      function send(event: string, data: string) {
        const escaped = data
          .split("\n")
          .map((line) => `data: ${line}`)
          .join("\n");
        controller.enqueue(encoder.encode(`event: ${event}\n${escaped}\n\n`));
      }

      const reader = stream.getReader();
      const decoder = new TextDecoder();
      try {
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          send("delta", decoder.decode(value));
        }
      } catch (e) {
        send("error", String(e));
        controller.close();
        return;
      }

      try {
        const t = await telemetry;
        send("telemetry", JSON.stringify(t));
      } catch (e) {
        send("error", String(e));
      }
      controller.close();
    },
  });

  return new Response(sse, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
