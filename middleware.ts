/**
 * Vercel runs this before the website and the API: a banned address gets nothing. The list lives
 * in the database (supabase `is_ip_banned`). If the database can't answer, the site stays up.
 */
export const config = { matcher: '/((?!assets/|ffmpeg/|icons/).*)' };

const KEEP = 60_000;
const known = new Map<string, { banned: boolean; until: number }>();

export default async function middleware(request: Request): Promise<Response | undefined> {
  const url = process.env.VITE_SUPABASE_URL;
  const key = process.env.VITE_SUPABASE_ANON_KEY;
  // Vercel writes this header itself: the visitor can't choose it.
  const ip = (request.headers.get('x-real-ip') ?? request.headers.get('x-forwarded-for'))
    ?.split(',')[0]
    ?.trim();
  if (!url || !key || !ip) return;

  let entry = known.get(ip);
  if (!entry || entry.until < Date.now()) {
    const banned = await fetch(`${url}/rest/v1/rpc/is_ip_banned`, {
      method: 'POST',
      headers: { apikey: key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ address: ip }),
      signal: AbortSignal.timeout(2000),
    })
      .then(async (r) => r.ok && (await r.json()) === true)
      .catch(() => false);
    if (known.size > 5000) known.clear();
    entry = { banned, until: Date.now() + KEEP };
    known.set(ip, entry);
  }
  if (!entry.banned) return;
  return new Response('Access blocked.', {
    status: 403,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}
