import { createClient } from '@supabase/supabase-js';
import { errorResponse, json } from './_lib/http.js';
import { isPublicUrl } from './_lib/netguard.js';

const MAX_HOPS = 5;

/**
 * When it can't get the file from the debrid service, Torrentio doesn't answer with an error but
 * redirects to a short video that says so (`/videos/failed_access_v3.mp4`). It must not be taken
 * for the film: nothing it holds can play, and every other link of the addon fails the same way.
 */
export const isRefusalVideo = (url: URL): boolean =>
  /(^|\.)strem\.fun$/.test(url.hostname) &&
  /^\/videos\/(failed|download_failed)/i.test(url.pathname);

/** The debrid service turned this link down. */
export class LinkRefused extends Error {}
const NO_STORE = { headers: { 'Cache-Control': 'no-store' } };

/**
 * Follows the redirects of a source's link to the address of the file, and says its size. TorBox answers with a
 * redirect that web pages are not allowed to read, so a phone can't follow it by itself.
 * Only the address goes through here, never the video. Links carry keys: nothing is logged.
 */
export async function follow(
  link: URL,
  viewerIp: string | null,
  allowed: (url: URL) => Promise<boolean> = isPublicUrl,
): Promise<{ url: string; total: number | null } | null> {
  let current = link;
  for (let hop = 0; hop < MAX_HOPS; hop++) {
    if (!(await allowed(current))) return null;
    // TorBox picks the closest file server by the address that asks: the viewer's, not ours.
    if (viewerIp && current.hostname === 'api.torbox.app' && !current.searchParams.has('user_ip'))
      current.searchParams.set('user_ip', viewerIp);
    const res = await fetch(current, {
      headers: { Range: 'bytes=0-0' },
      redirect: 'manual',
      signal: AbortSignal.timeout(10_000),
    });
    void res.body?.cancel().catch(() => {});
    const next = res.status >= 300 && res.status < 400 ? res.headers.get('location') : null;
    if (!next) {
      if (!res.ok) return null;
      const total = Number(res.headers.get('content-range')?.split('/')[1]) || null;
      return { url: current.toString(), total };
    }
    current = new URL(next, current);
    if (isRefusalVideo(current)) throw new LinkRefused(current.pathname);
  }
  return null;
}

/** POST, so the link stays out of the address (and of the request logs). Members only. */
export async function POST(request: Request): Promise<Response> {
  const url = process.env.VITE_SUPABASE_URL;
  const key = process.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !key) return errorResponse(500, 'Supabase is not configured');
  const authorization = request.headers.get('authorization') ?? '';
  if (!authorization.startsWith('Bearer ')) return errorResponse(401, 'Sign in first');

  const input = (await request.json().catch(() => null)) as { url?: unknown } | null;
  if (typeof input?.url !== 'string' || !URL.canParse(input.url))
    return errorResponse(400, 'Bad request');

  const supabase = createClient(url, key, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const member = await supabase.rpc('is_member');
  if (member.error || member.data !== true) return errorResponse(403, 'Members only');

  const viewerIp = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || null;
  let refused = false;
  const target = await follow(new URL(input.url), viewerIp).catch((err: unknown) => {
    refused = err instanceof LinkRefused;
    return null;
  });
  if (target) return json(target, NO_STORE);
  // Told apart from "did not answer": asking again cannot help, so the player skips the addon.
  return refused ? errorResponse(502, 'refused') : errorResponse(502, 'The link did not answer');
}
