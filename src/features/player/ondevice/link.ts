import { supabase } from '@/lib/supabase';
import { mark, seconds } from '../diagnostics';

/** Ends a request that never answers, so the player moves on instead of loading forever. */
export const timed = (ms: number, signal?: AbortSignal) =>
  signal ? AbortSignal.any([signal, AbortSignal.timeout(ms)]) : AbortSignal.timeout(ms);

/** The size of the file, or null when a web page may not read this address. */
async function sizeOf(url: string): Promise<number | null> {
  try {
    const res = await fetch(url, { method: 'HEAD', signal: timed(15_000) });
    return res.ok ? Number(res.headers.get('content-length')) || null : null;
  } catch {
    return null;
  }
}

/** Services whose links always pass through an address web pages may not read. */
const CLOSED = /(^|\.)(torrentio\.strem\.fun|torbox\.app)$/;

/**
 * The address the file can be read from here, and its size. Some links (TorBox) redirect
 * through a place that web pages may not read: the site is asked where they end.
 */
export async function openLink(url: string): Promise<{ target: string; total: number }> {
  const t0 = Date.now();
  // Trying them first only loses seconds: it always fails.
  const direct = CLOSED.test(new URL(url).hostname) ? null : await sizeOf(url);
  if (direct) return { target: url, total: direct };

  mark('device: asking the site where the link leads');
  const { data } = await supabase.auth.getSession();
  const res = await fetch('/api/resolve', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${data.session?.access_token ?? ''}`,
    },
    body: JSON.stringify({ url }),
    signal: timed(30_000),
  });
  if (!res.ok) throw new Error(`link not resolved: HTTP ${res.status}`);
  const { url: target, total: known } = (await res.json()) as {
    url: string;
    total?: number | null;
  };
  const total = known ?? (await sizeOf(target));
  if (!total) throw new Error(`file not readable at ${new URL(target).host}`);
  mark(`device: link resolved after ${seconds(t0)}`);
  return { target, total };
}
