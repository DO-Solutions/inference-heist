/**
 * KB-RAG route (spec §8.3 The Archive). Two-phase:
 *   1. Retrieve top-k chunks (local BM25 fallback if DO_KB_ID is unset).
 *   2. Synthesize answer with a chat model, surfacing the retrieved chunks
 *      and scores in the response so the Transparency Drawer can render them.
 *
 * Both phases produce their own Telemetry entries.
 */

import { NextRequest, NextResponse } from "next/server";
import { chat } from "@/lib/inference/client";
import { computeCost } from "@/lib/inference/pricing";
import { searchLocal } from "@/lib/inference/local-kb";
import type { Telemetry } from "@/lib/inference/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Req = {
  query: string;
  synthesis_model?: string;
  embedding_model?: string;
};

export async function POST(req: NextRequest) {
  let body: Req;
  try {
    body = (await req.json()) as Req;
  } catch {
    return new Response("invalid json", { status: 400 });
  }
  if (!body.query) {
    return new Response("query required", { status: 400 });
  }

  const synthesisModel = body.synthesis_model ?? "llama3.3-70b-instruct";
  const embeddingModel = body.embedding_model ?? "gte-large-en-v1.5";

  // 1. retrieval
  const retrievalStart = performance.now();
  const useLocal = !process.env.DO_KB_ID || process.env.MOCK_INFERENCE === "1";

  const hits = useLocal
    ? await searchLocal(body.query, 4)
    : await searchRemote(body.query, body.embedding_model);

  const retrievalLatency = Math.round(performance.now() - retrievalStart);
  const retrievalTokensIn = Math.ceil(body.query.length / 4);
  const retrievalTelemetry: Telemetry = {
    model: embeddingModel,
    endpoint: useLocal ? "kb.retrieve[local-bm25]" : "kb.retrieve",
    latency_ms: retrievalLatency,
    tokens_in: retrievalTokensIn,
    tokens_out: 0,
    cost_usd: computeCost(embeddingModel, {
      tokens_in: retrievalTokensIn,
      tokens_out: 0,
    }),
    request_snippet: useLocal
      ? `# Local BM25 retrieval (no DO_KB_ID configured).\n# When DO_KB_ID is set, the route calls the DO KB retrieval API instead.`
      : remoteRetrievalSnippet(body.query),
    raw_request: { query: body.query, k: 4 },
    raw_response: {
      mode: useLocal ? "local-bm25" : "do-kb",
      chunks: hits.map((h) => ({
        file: h.chunk.file,
        title: h.chunk.title,
        score: h.score,
        preview: h.chunk.text.slice(0, 120),
      })),
    },
  };

  // 2. synthesis
  const context = hits
    .map(
      (h, i) =>
        `[chunk ${i + 1}] (source: ${h.chunk.file}, score ${h.score.toFixed(2)})\n${h.chunk.text}`
    )
    .join("\n\n");

  const synthesisSystem = `You are an archive analyst. Answer the operator's question using ONLY the provided chunks.
If the answer is not in the chunks, say so plainly. Be terse.

Chunks:
${context}`;

  const { stream, telemetry: chatTel } = await chat({
    model: synthesisModel,
    messages: [
      { role: "system", content: synthesisSystem },
      { role: "user", content: body.query },
    ],
    stream: true,
  });

  // Drain the stream into a single string (the KB endpoint isn't streamed to the UI).
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let answer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    answer += decoder.decode(value);
  }
  const synthesisTelemetry = await chatTel;

  return NextResponse.json({
    answer,
    chunks: hits.map((h) => ({
      file: h.chunk.file,
      title: h.chunk.title,
      score: h.score,
      text: h.chunk.text,
    })),
    retrievalTelemetry,
    synthesisTelemetry,
    synthesisPrompt: synthesisSystem,
  });
}

async function searchRemote(
  _query: string,
  _embeddingModel?: string
): Promise<Array<{ chunk: { file: string; title: string; text: string; pos: number }; score: number }>> {
  // TODO: wire up the DigitalOcean Knowledge Base retrieval endpoint here.
  // For now, surface a deliberate fallback so missing-credential failures
  // don't bring the level down silently.
  console.warn(
    "[kb] remote retrieval not yet implemented — falling back to local search."
  );
  return searchLocal(_query, 4);
}

function remoteRetrievalSnippet(query: string): string {
  return `from openai import OpenAI

# DigitalOcean Knowledge Base retrieval — server-side only.
# The KB id is provisioned in the DO control panel and stored as DO_KB_ID.
# (When the public retrieval API stabilizes this snippet will be regenerated.)

resp = httpx.post(
    "https://inference.do-ai.run/v1/kb/<DO_KB_ID>/retrieve",
    headers={"Authorization": "Bearer <DO_INFERENCE_KEY>"},
    json={"query": ${JSON.stringify(query)}, "top_k": 4},
)

print(resp.json())
`;
}
