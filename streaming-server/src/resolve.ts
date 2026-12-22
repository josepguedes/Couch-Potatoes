/**
 * A debrid link (Torrentio's /resolve/…) is an address that redirects to the file, and asking
 * it takes seconds. It is followed once and the answer is used by everything that reads the
 * file (codecs, hash, conversion, subtitle sync) for a few minutes.
 */
import { assertPublicUrl } from './netguard.ts';
import { forgetRemote } from './remote.ts';

/** Short: the final address can expire, or be a "still downloading" placeholder. */
const KEEP_MS = 10 * 60_000;
const known = new Map<string, { target: string; at: number }>();
const pending = new Map<string, Promise<string>>();

/** The final address if it is already known, else the one given. */
export function knownTarget(url: string): string {
  const hit = known.get(url);
  return hit && Date.now() - hit.at < KEEP_MS ? hit.target : url;
}

export function forgetTarget(url: string): void {
  const target = known.get(url)?.target;
  known.delete(url);
  // What was kept of the file's ends belongs to that address too.
  forgetRemote(target ?? url);
}

async function follow(url: string, check: (u: URL) => Promise<void>): Promise<string> {
  let current = new URL(url);
  for (let hop = 0; hop < 5; hop++) {
    await check(current);
    const res = await fetch(current, {
      headers: { Range: 'bytes=0-0' },
      redirect: 'manual',
      signal: AbortSignal.timeout(10_000),
    });
    void res.body?.cancel().catch(() => {});
    const next = res.status >= 300 && res.status < 400 ? res.headers.get('location') : null;
    if (!next) {
      // Still on the same host: an error page or a placeholder, not the file's server.
      return res.ok && current.host !== new URL(url).host ? current.toString() : url;
    }
    current = new URL(next, current);
  }
  return url;
}

/** Follows the redirects of `url` (once, however many ask). Never fails: worst case `url`. */
export function directUrl(url: string, check = assertPublicUrl): Promise<string> {
  const hit = knownTarget(url);
  if (hit !== url) return Promise.resolve(hit);
  let p = pending.get(url);
  if (!p) {
    p = follow(url, check)
      .catch(() => url)
      .then((target) => {
        if (target !== url) known.set(url, { target, at: Date.now() });
        if (known.size > 500) known.delete(known.keys().next().value!);
        return target;
      })
      .finally(() => pending.delete(url));
    pending.set(url, p);
  }
  return p;
}

/**
 * Runs `read` on the final address; if that fails, once more on the original one. Not when the
 * caller gave up (`signal`): the address is fine, and asking the link again takes seconds.
 */
export async function withDirectUrl<T>(
  url: string,
  read: (target: string) => Promise<T>,
  signal?: AbortSignal,
) {
  const target = await directUrl(url);
  try {
    return await read(target);
  } catch (err) {
    if (target === url || signal?.aborted) throw err;
    forgetTarget(url);
    return read(url);
  }
}
