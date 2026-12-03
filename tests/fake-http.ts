// Test doubles for node:http requests. The MCP SDK's Node transport (from
// 1.2x) converts the request with @hono/node-server, which reads
// `rawHeaders` as Node fills it: a flat [name, value, ...] list.
import type { IncomingMessage } from 'node:http';

export function withRawHeaders(
  req: Record<string, unknown> & { headers?: Record<string, unknown> }
): IncomingMessage {
  const rawHeaders: string[] = [];
  for (const [name, value] of Object.entries(req.headers ?? {})) {
    for (const one of Array.isArray(value) ? value : [value]) {
      if (one !== undefined) rawHeaders.push(name, String(one));
    }
  }
  return { ...req, rawHeaders } as unknown as IncomingMessage;
}

/** A response chunk as text: the transport writes strings or bytes. */
export function chunkText(chunk: unknown): string {
  return typeof chunk === 'string'
    ? chunk
    : chunk instanceof Uint8Array
      ? Buffer.from(chunk).toString('utf8')
      : String(chunk);
}
