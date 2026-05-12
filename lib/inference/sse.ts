/**
 * Browser-side SSE consumer for the route handlers. Returns an async iterator
 * of typed events. The route format is:
 *
 *   event: <name>
 *   data: <one-line-of-text>
 *   data: <another-line>      (multi-line data fragments are joined with \n)
 *   \n
 */

export type SseEvent =
  | { type: "delta"; data: string }
  | { type: "telemetry"; data: string }
  | { type: "error"; data: string };

export async function* readSse(
  res: Response
): AsyncGenerator<SseEvent, void, undefined> {
  if (!res.body) throw new Error("response has no body");
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let sep: number;
    while ((sep = buffer.indexOf("\n\n")) !== -1) {
      const block = buffer.slice(0, sep);
      buffer = buffer.slice(sep + 2);

      let type: SseEvent["type"] | null = null;
      const dataLines: string[] = [];
      for (const line of block.split("\n")) {
        if (line.startsWith("event:")) {
          type = line.slice(6).trim() as SseEvent["type"];
        } else if (line.startsWith("data:")) {
          dataLines.push(line.slice(5).replace(/^ /, ""));
        }
      }
      if (type) yield { type, data: dataLines.join("\n") } as SseEvent;
    }
  }
}
