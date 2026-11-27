import type { IncomingMessage, ServerResponse } from 'node:http';
import { config } from './config.ts';
import { StreamError } from './errors.ts';

/**
 * `Range: bytes=…` → the inclusive byte range to send. Null when there is no
 * (usable) header, meaning "send everything"; throws 416 for an unsatisfiable range.
 */
export function parseRange(
  header: string | undefined,
  size: number,
): { start: number; end: number } | null {
  if (!header) return null;
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!m || (m[1] === '' && m[2] === '')) return null; // multi-range or junk: ignore it
  let start: number;
  let end: number;
  if (m[1] === '') {
    const suffix = Number(m[2]);
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number(m[1]);
    end = m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1);
  }
  if (start >= size || start > end)
    throw new StreamError('range_not_satisfiable', 416, 'Bad range');
  return { start, end };
}

export function cors(req: IncomingMessage, res: ServerResponse): void {
  const origin = req.headers.origin;
  const all = config.allowedOrigins.includes('*');
  if (all) res.setHeader('Access-Control-Allow-Origin', '*');
  else if (origin && config.allowedOrigins.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Range');
  res.setHeader(
    'Access-Control-Expose-Headers',
    'Content-Length, Content-Range, Accept-Ranges, X-Subtitle-Complete',
  );
  // Chrome's Private Network Access: lets an https site reach this server on the LAN / localhost.
  if (req.headers['access-control-request-private-network'] === 'true')
    res.setHeader('Access-Control-Allow-Private-Network', 'true');
}

export function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const data = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(data),
    'Cache-Control': 'no-store',
  });
  res.end(data);
}

export function sendError(res: ServerResponse, err: unknown): void {
  const e =
    err instanceof StreamError
      ? err
      : new StreamError('internal', 500, err instanceof Error ? err.message : String(err));
  if (res.headersSent) {
    res.destroy();
    return;
  }
  sendJson(res, e.status, { error: e.code, message: e.message });
}

export async function readJson(req: IncomingMessage, limit = 64_000): Promise<unknown> {
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > limit) throw new StreamError('too_large', 413, 'Request body too large');
    chunks.push(chunk as Buffer);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
  } catch {
    throw new StreamError('bad_json', 400, 'Body is not valid JSON');
  }
}
