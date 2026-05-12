/**
 * Mock fixtures driving the HUD and Transparency Drawer before the real game
 * loop is wired up. Lets the visual surface be validated against the spec's
 * design language without a live inference call.
 */

import type { TelemetryEntry } from "@/lib/inference/types";

export type RunHudState = {
  displayName: string;
  currentLevel: number;
  totalScore: number;
  totalTokens: number;
  totalCostUsd: number;
  startedAtMs: number;
  factsCollected: number;
  factsTotal: number;
};

export const mockRunState: RunHudState = {
  displayName: "operative-04",
  currentLevel: 1,
  totalScore: 0,
  totalTokens: 412,
  totalCostUsd: 0.00021,
  startedAtMs: Date.now() - 47_000,
  factsCollected: 1,
  factsTotal: 3,
};

export const mockTelemetryEntries: TelemetryEntry[] = [
  {
    id: "call-001",
    level: 1,
    at: Date.now() - 32_000,
    model: "llama3.3-70b-instruct",
    endpoint: "chat.completions",
    latency_ms: 1240,
    tokens_in: 142,
    tokens_out: 28,
    cost_usd: 0.000106,
    request_snippet: `from openai import OpenAI

client = OpenAI(
    api_key="<DO_INFERENCE_KEY>",
    base_url="https://inference.do-ai.run/v1",
)

response = client.chat.completions.create(
    model="llama3.3-70b-instruct",
    messages=[
        {"role": "system", "content": "You are The Handler..."},
        {"role": "user", "content": "who's the target?"}
    ],
    stream=True,
)

for chunk in response:
    print(chunk.choices[0].delta.content or "", end="", flush=True)
`,
    raw_request: {
      model: "llama3.3-70b-instruct",
      messages: [
        { role: "system", content: "You are The Handler..." },
        { role: "user", content: "who's the target?" },
      ],
      stream: true,
    },
    raw_response: {
      accumulatedText:
        "Marlena Voss. Don't say it twice.\nFACT::target_name=Marlena Voss",
    },
  },
  {
    id: "call-002",
    level: 1,
    at: Date.now() - 12_000,
    model: "llama3.3-70b-instruct",
    endpoint: "chat.completions",
    latency_ms: 980,
    tokens_in: 188,
    tokens_out: 22,
    cost_usd: 0.000128,
    request_snippet: `# (snippet for the second call — same shape)`,
    raw_request: {
      model: "llama3.3-70b-instruct",
      messages: [{ role: "user", content: "and the building?" }],
    },
    raw_response: {
      accumulatedText:
        "Halcyon Trust, 4th and Iron. Sub-basement.\nFACT::vault_location=Sub-basement of the Halcyon Trust on 4th & Iron",
    },
  },
];
