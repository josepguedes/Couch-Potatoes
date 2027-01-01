/**
 * A relay for live video: the request goes out from this computer as a player app's would (no
 * `Origin`, no page's headers) and what comes back is sent on to the page. Some live sources answer
 * a web page with a notice in place of the channel, and a page on https cannot ask for plain
 * http at all: through this they can.
 *
 *   GET /relay?url=…   the video, or a playlist with every address in it pointing back here
 *
 * Only for the website's own pages, and only when the server is this computer's alone.
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { Readable } from 'node:stream';
import { config } from './config.ts';
import { StreamError } from './errors.ts';
import { assertPublicUrl } from './netguard.ts';

/** Pages that may use it: anyone else's page could otherwise use this computer as its own relay. */
export const RELAY_ORIGINS = new Set([
  'https://www.couchpotatoes.online',
  'https://couchpotatoes.online',
  'http://localhost:4000',
  'http://127.0.0.1:4000',
  'http://localhost:5173',
]);

const LOOPBACK = new Set(['127.0.0.1', 'localhost', '::1']);
const HOPS = 4;
/** A playlist is text of a few KB; anything much larger is not one. */
const PLAYLIST_MAX = 2_000_000;

/** Every address in a playlist, made whole and pointed at the relay. */
export function rewritePlaylist(text: string, from: URL, relay: string): string {
  const through = (address: string) => {
    try {
      return `${relay}/relay?url=${encodeURIComponent(new URL(address, from).href)}`;
    } catch {
      return address;
    }
  };
  return text
    .split(/\r?\n/)
    .map((line) => {
      const t = line.trim();
      if (!t) return line;
      if (!t.startsWith('#')) return through(t);
      // Keys, init segments, audio and subtitle lists carry theirs in `URI="…"`.
      return line.replace(/URI="([^"]+)"/g, (_m, uri: string) => `URI="${through(uri)}"`);
    })
    .join('\n');
}

export async function relay(
  req: IncomingMessage,
  res: ServerResponse,
  raw: string | null,
): Promise<void> {
  if (!LOOPBACK.has(config.host))
    throw new StreamError('forbidden', 403, 'The relay is only for a server on this computer');
  const origin = req.headers.origin;
  if (origin && !RELAY_ORIGINS.has(origin))
    throw new StreamError('forbidden', 403, 'This page may not use the relay');
  if (!raw || !/^https?:\/\//i.test(raw)) throw new StreamError('bad_url', 400, 'Invalid address');

  // Every hop is checked, not only the first address.
  let target = new URL(raw);
  let upstream: Response | null = null;
  const abort = new AbortController();
  res.once('close', () => abort.abort());
  for (let hop = 0; hop <= HOPS; hop++) {
    await assertPublicUrl(target);
    upstream = await fetch(target, {
      redirect: 'manual',
      signal: AbortSignal.any([abort.signal, AbortSignal.timeout(20_000)]),
      headers: {
        'User-Agent': 'Mozilla/5.0',
        ...(req.headers.range ? { Range: String(req.headers.range) } : {}),
      },
    }).catch(() => null);
    const next =
      upstream && upstream.status >= 300 && upstream.status < 400
        ? upstream.headers.get('location')
        : null;
    if (!next) break;
    target = new URL(next, target);
    if (!/^https?:$/.test(target.protocol))
      throw new StreamError('bad_url', 400, 'Invalid address');
    upstream = null;
  }
  if (!upstream) throw new StreamError('upstream_failed', 502, 'The source did not answer');

  const type = upstream.headers.get('content-type') ?? 'application/octet-stream';
  const self = `http://${req.headers.host ?? `${config.host}:${config.port}`}`;
  const playlist = /mpegurl/i.test(type) || /\.m3u8(\?|$)/i.test(target.pathname + target.search);
  if (playlist && upstream.ok) {
    const text = await upstream.text();
    if (text.length <= PLAYLIST_MAX && text.startsWith('#EXTM3U')) {
      const body = Buffer.from(rewritePlaylist(text, target, self));
      res.writeHead(200, {
        'Content-Type': 'application/vnd.apple.mpegurl',
        'Content-Length': body.length,
        'Cache-Control': 'no-store',
      });
      return void res.end(body);
    }
    // Not a playlist after all: sent as it is.
    const body = Buffer.from(text);
    res.writeHead(upstream.status, { 'Content-Type': type, 'Content-Length': body.length });
    return void res.end(body);
  }
  const headers: Record<string, string> = { 'Content-Type': type, 'Cache-Control': 'no-store' };
  for (const name of ['content-length', 'content-range', 'accept-ranges'])
    if (upstream.headers.has(name)) headers[name] = upstream.headers.get(name)!;
  res.writeHead(upstream.status, headers);
  if (!upstream.body) return void res.end();
  Readable.fromWeb(upstream.body as import('node:stream/web').ReadableStream)
    .on('error', () => res.destroy())
    .pipe(res);
}
