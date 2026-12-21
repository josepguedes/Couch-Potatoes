import { cdnCache, errorResponse } from './_lib/http.js';

/**
 * Fallback for subtitles when the viewer's computer has no working streaming server
 * (subtitle hosts block direct requests from a web page). Only known subtitle hosts,
 * so this can't be used to fetch anything else.
 */
const HOSTS = ['strem.io', 'opensubtitles.org', 'opensubtitles.com'];
/** Vercel refuses responses over 4.5 MB; real subtitle files are far smaller. */
const MAX_BYTES = 4_000_000;

function allowed(url: URL): boolean {
  return (
    url.protocol === 'https:' &&
    !url.port &&
    HOSTS.some((h) => url.hostname === h || url.hostname.endsWith(`.${h}`))
  );
}

export async function GET(request: Request): Promise<Response> {
  let target: URL;
  try {
    target = new URL(new URL(request.url).searchParams.get('url') ?? '');
  } catch {
    return errorResponse(400, 'Invalid subtitle URL');
  }
  // Redirects are followed by hand so that every hop is checked.
  for (let hop = 0; hop < 4; hop++) {
    if (!allowed(target)) return errorResponse(403, 'Subtitle host not allowed');
    const res = await fetch(target, {
      redirect: 'manual',
      signal: AbortSignal.timeout(8_000),
    }).catch(() => null);
    if (!res) break;
    const next = res.status >= 300 && res.status < 400 ? res.headers.get('location') : null;
    if (next) {
      target = new URL(next, target);
      continue;
    }
    // Passed on so the player waits and asks again.
    if (res.status === 429 || res.status === 503) return errorResponse(res.status, 'Busy');
    if (!res.ok) break;
    const body = await res.arrayBuffer();
    if (body.byteLength > MAX_BYTES) return errorResponse(413, 'Subtitle file too large');
    return new Response(body, {
      headers: {
        'Content-Type': 'text/plain; charset=binary',
        'Cache-Control': cdnCache(86_400),
      },
    });
  }
  return errorResponse(502, 'Could not download the subtitles');
}
