/**
 * Smoke test (spec §14 step 2). Calls a Llama chat model through the wrapped
 * client and prints the Telemetry object. Defaults to mock mode if no key is
 * present — set DO_INFERENCE_KEY in .env.local and unset MOCK_INFERENCE to
 * exercise the real API.
 *
 * Run with:  npx tsx scripts/smoke-inference.ts
 */

import { config } from "dotenv";
import { chat, isMockMode } from "../lib/inference/client";

config({ path: ".env.local" });
config({ path: ".env" });

async function main() {
  console.log(
    `[smoke] mode: ${isMockMode() ? "mock" : "live"}  base: ${process.env.DO_INFERENCE_BASE_URL ?? "<default>"}\n`
  );

  const { stream, telemetry } = await chat({
    model: "llama3.3-70b-instruct",
    messages: [
      {
        role: "system",
        content:
          "You are The Handler, a terse paranoid fixer. Answer in two short sentences.",
      },
      {
        role: "user",
        content: "Who is the target?",
      },
    ],
    stream: true,
  });

  process.stdout.write("[stream] ");
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    process.stdout.write(decoder.decode(value));
  }
  process.stdout.write("\n\n");

  const t = await telemetry;
  console.log("[telemetry]");
  console.log(JSON.stringify(t, null, 2));
}

main().catch((e) => {
  console.error("[smoke] failed:", e);
  process.exit(1);
});
