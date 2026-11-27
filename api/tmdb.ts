import { cdnCache, errorResponse } from './_lib/http.js';
import { resolveTmdbRequest, tmdbPathOf } from './_lib/tmdb-routes.js';

const TMDB = 'https://api.themoviedb.org/3/';

/**
 * GET /api/tmdb?path=<tmdb path>&<params>
 * Allowlisted, read-only TMDB proxy. The token never leaves the server and
 * responses are cached at the Vercel edge (s-maxage + stale-while-revalidate).
 */
export async function GET(request: Request): Promise<Response> {
  const token = process.env.TMDB_READ_TOKEN;
  if (!token) return errorResponse(500, 'TMDB is not configured');

  const url = new URL(request.url);
  const path = tmdbPathOf(url);
  const resolved = resolveTmdbRequest(path, url.searchParams);
  if (!resolved) {
    // Says what was received, to tell a refused route from a mangled one when debugging.
    const res = errorResponse(404, 'Not found');
    res.headers.set('X-Tmdb-Path', encodeURIComponent(path).slice(0, 200));
    return res;
  }

  let upstream: Response;
  try {
    upstream = await fetch(`${TMDB}${resolved.path}?${resolved.search}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    return errorResponse(502, 'TMDB unreachable');
  }

  if (!upstream.ok) {
    // Don't cache failures; pass 404 through, collapse everything else.
    return errorResponse(upstream.status === 404 ? 404 : 502, 'TMDB error');
  }

  return new Response(upstream.body, {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': cdnCache(resolved.ttl),
    },
  });
}
