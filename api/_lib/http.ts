/** Small helpers shared by Vercel functions (Web-standard Request/Response handlers). */

export function json(body: unknown, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers);
  headers.set('Content-Type', 'application/json; charset=utf-8');
  return new Response(JSON.stringify(body), { ...init, headers });
}

export function errorResponse(status: number, message: string): Response {
  return json({ error: message }, { status, headers: { 'Cache-Control': 'no-store' } });
}

/** CDN cache header: fresh for `sMaxAge` seconds, then served stale while revalidating. */
export function cdnCache(sMaxAge: number, staleWhileRevalidate = sMaxAge * 4): string {
  return `public, max-age=0, s-maxage=${sMaxAge}, stale-while-revalidate=${staleWhileRevalidate}`;
}
