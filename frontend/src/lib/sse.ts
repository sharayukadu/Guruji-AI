import { request } from "./api";

export interface SSEEvent { event: string; data: any }

/** Parse a text/event-stream body incrementally. Exported for unit tests. */
export function parseSSEBuffer(buffer: string): { events: SSEEvent[]; rest: string } {
  const events: SSEEvent[] = [];
  const blocks = buffer.split("\n\n");
  const rest = blocks.pop() ?? "";
  for (const block of blocks) {
    let event = "message"; const data: string[] = [];
    for (const line of block.split("\n")) {
      if (line.startsWith("event:")) event = line.slice(6).trim();
      else if (line.startsWith("data:")) data.push(line.slice(5).trimStart());
    }
    if (data.length) { try { events.push({ event, data: JSON.parse(data.join("\n")) }); } catch { /* ignore malformed */ } }
  }
  return { events, rest };
}

/** POST and consume an SSE response. Pre-stream failures throw ApiError (429, 404, 503...). */
export async function streamSSE(path: string, body: unknown, onEvent: (e: SSEEvent) => void, signal?: AbortSignal): Promise<void> {
  const res = await request(path, { method: "POST", body, signal });
  if (!res.body) throw new Error("Streaming is not supported by this browser.");
  const reader = res.body.getReader(); const dec = new TextDecoder(); let buf = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true }).replace(/\r\n/g, "\n");
    const { events, rest } = parseSSEBuffer(buf); buf = rest;
    events.forEach(onEvent);
  }
}
