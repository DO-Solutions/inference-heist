/**
 * Builds runnable code snippets for the Transparency Drawer's "Snippet" tab.
 * Spec §10.2: snippets must be runnable as-is — including base_url, model id,
 * and a placeholder for the API key.
 */

const BASE_URL = process.env.DO_INFERENCE_BASE_URL ?? "https://inference.do-ai.run/v1";

export function pythonChatSnippet(args: {
  model: string;
  messages: unknown;
}): string {
  return `from openai import OpenAI

client = OpenAI(
    api_key="<DO_INFERENCE_KEY>",
    base_url="${BASE_URL}",
)

response = client.chat.completions.create(
    model=${JSON.stringify(args.model)},
    messages=${JSON.stringify(args.messages, null, 4)},
    stream=True,
)

for chunk in response:
    print(chunk.choices[0].delta.content or "", end="", flush=True)
`;
}

export function curlChatSnippet(args: {
  model: string;
  messages: unknown;
}): string {
  const body = JSON.stringify(
    { model: args.model, messages: args.messages, stream: true },
    null,
    2
  );
  return `curl ${BASE_URL}/chat/completions \\
  -H "Authorization: Bearer $DO_INFERENCE_KEY" \\
  -H "Content-Type: application/json" \\
  -d '${body.replace(/'/g, "'\\''")}'
`;
}

export function nodeChatSnippet(args: {
  model: string;
  messages: unknown;
}): string {
  return `import OpenAI from "openai";

const client = new OpenAI({
  apiKey: process.env.DO_INFERENCE_KEY,
  baseURL: "${BASE_URL}",
});

const stream = await client.chat.completions.create({
  model: ${JSON.stringify(args.model)},
  messages: ${JSON.stringify(args.messages, null, 2)},
  stream: true,
});

for await (const chunk of stream) {
  process.stdout.write(chunk.choices[0]?.delta?.content ?? "");
}
`;
}

export function pythonImageSnippet(args: {
  model: string;
  prompt: string;
}): string {
  return `from openai import OpenAI

client = OpenAI(
    api_key="<DO_INFERENCE_KEY>",
    base_url="${BASE_URL}",
)

img = client.images.generate(
    model=${JSON.stringify(args.model)},
    prompt=${JSON.stringify(args.prompt)},
)

print(img.data[0].url or img.data[0].b64_json[:80] + "...")
`;
}

export function pythonEmbeddingSnippet(args: {
  model: string;
  input: string | string[];
}): string {
  return `from openai import OpenAI

client = OpenAI(
    api_key="<DO_INFERENCE_KEY>",
    base_url="${BASE_URL}",
)

resp = client.embeddings.create(
    model=${JSON.stringify(args.model)},
    input=${JSON.stringify(args.input)},
)

print(len(resp.data[0].embedding), "dims")
`;
}
