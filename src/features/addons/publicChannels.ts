/**
 * Free public TV channels in Portuguese, from the iptv-org lists (an M3U playlist, served
 * with open CORS). They work without any addon, so the TV section is never empty.
 */
export const PUBLIC_CHANNELS_URL = 'https://iptv-org.github.io/iptv/countries/pt.m3u';

export type PublicChannel = {
  id: string;
  /** Without the quality tag the list adds, e.g. "TVI (720p)" → "TVI". */
  name: string;
  poster: string | null;
  href: string;
  /** Picture height the list gives (720, 1080…), 0 when it doesn't say. */
  height: number;
  /** Headers the channel's server asks for; a browser can't send them, our server can. */
  userAgent?: string;
  referer?: string;
};

const httpUrl = (v: string | undefined): string | null => (v && /^https?:\/\//i.test(v) ? v : null);

/** `#EXTINF:-1 tvg-logo="…",Name` followed by the stream's address. Best picture first. */
export function parseM3u(text: string): PublicChannel[] {
  const lines = text.split(/\r?\n/).map((l) => l.trim());
  const seen = new Set<string>();
  const out: PublicChannel[] = [];
  for (let i = 0; i < lines.length; i++) {
    const info = lines[i]!;
    if (!info.startsWith('#EXTINF')) continue;
    // What follows (options, then the address) up to the next channel.
    const body = lines.slice(i + 1, i + 6);
    const end = body.findIndex((l) => l.startsWith('#EXTINF'));
    const own = end === -1 ? body : body.slice(0, end);
    const href = httpUrl(own.find((l) => l && !l.startsWith('#')));
    const rawName = info.slice(info.lastIndexOf(',') + 1);
    const name = rawName.replace(/\s*\((?:\d{3,4}p)\)/g, '').trim();
    if (!href || !name || seen.has(href)) continue;
    seen.add(href);
    const option = (key: string) =>
      own.find((l) => l.startsWith(`#EXTVLCOPT:${key}=`))?.slice(`#EXTVLCOPT:${key}=`.length) ??
      new RegExp(`${key}="([^"]*)"`).exec(info)?.[1];
    out.push({
      id: href,
      name,
      poster: httpUrl(/tvg-logo="([^"]*)"/.exec(info)?.[1]),
      href,
      height: Number(/\((\d{3,4})p\)/.exec(rawName)?.[1] ?? 0),
      userAgent: option('http-user-agent') || undefined,
      referer: option('http-referrer') || undefined,
    });
  }
  return out.sort((a, b) => b.height - a.height || a.name.localeCompare(b.name));
}

/** The list also has foreign-language copies of Portuguese-looking channels. */
const NOT_PORTUGUESE =
  /\((?:france|united kingdom|uk|usa?)\)|\btrailers uk\b|mana (?:cirkev|church|eglise|iglesia|tserkov)|tv mana (?:english|espanhol|russkiy)/i;

/** One entry per channel name: the best picture wins (the list is already best first). */
export function dedupeByName(channels: PublicChannel[]): PublicChannel[] {
  const seen = new Set<string>();
  return channels.filter((c) => {
    if (NOT_PORTUGUESE.test(c.name)) return false;
    const key = c.name
      .toLowerCase()
      .replace(/\[.*?\]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    return !seen.has(key) && seen.add(key);
  });
}

/**
 * Keeps the channels that are on air right now. Our streaming server asks each channel
 * (a browser can't: most lists have no CORS). Without a server, or if it fails, all stay.
 */
export async function onlyOnAir(
  channels: PublicChannel[],
  server: string,
  signal?: AbortSignal,
): Promise<PublicChannel[]> {
  const base = server.replace(/\/+$/, '');
  const alive = new Set<string>();
  try {
    for (let i = 0; i < channels.length; i += 24) {
      const batch = channels.slice(i, i + 24);
      const res = await fetch(`${base}/live/check`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channels: batch.map((c) => ({ src: c.href, ua: c.userAgent, referer: c.referer })),
        }),
        signal,
      });
      if (!res.ok) return channels;
      const data = (await res.json()) as { results?: { src: string; ok: boolean }[] };
      for (const r of data.results ?? []) if (r.ok) alive.add(r.src);
    }
  } catch {
    if (signal?.aborted) throw new Error('aborted');
    return channels;
  }
  return channels.filter((c) => alive.has(c.href));
}

export async function fetchPublicChannels(
  signal?: AbortSignal,
  server?: string | null,
): Promise<PublicChannel[]> {
  const res = await fetch(PUBLIC_CHANNELS_URL, { signal });
  if (!res.ok) throw new Error(`Channel list failed (${res.status})`);
  const all = parseM3u(await res.text());
  return dedupeByName(server ? await onlyOnAir(all, server, signal) : all);
}
