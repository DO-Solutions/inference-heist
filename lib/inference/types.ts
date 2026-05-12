/**
 * Telemetry — every inference call returns one of these alongside its result.
 * The route handler forwards it to the client so the Transparency Drawer can
 * surface model, tokens, latency, cost, and a copy-paste snippet (spec §6.1).
 */
export type Telemetry = {
  model: string;
  endpoint: string; // e.g. "chat.completions", "images.generate"
  latency_ms: number;
  tokens_in: number;
  tokens_out: number;
  cost_usd: number;
  request_snippet: string; // syntax-highlightable code the user could copy
  raw_request: unknown;
  raw_response: unknown;
};

export type TelemetryEntry = Telemetry & {
  id: string; // unique per call, used for the drawer timeline
  level: number; // which level the call came from
  at: number; // epoch ms
};

/** Modality tag drives the icon and label in the Transparency Drawer. */
export type Modality =
  | "chat"
  | "vision"
  | "image"
  | "tts"
  | "stt"
  | "embed"
  | "kb"
  | "route";
