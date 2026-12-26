/**
 * Live sport from an installed Stremio-style addon of type `sport`: the matches on now and the TV
 * channels, with the order in which their sources are worth trying.
 */
import { addonGet, parseStreams, resourceUrl, type AddonStream } from '@/features/addons/stremio';
import type { Addon } from '@/lib/database.types';

export type SportsItem = {
  id: string;
  name: string;
  poster: string | null;
  when: string | null;
  genres: string[];
};

/** One card of a channel: every version of it the addon lists, the best one first. */
export type Channel = { name: string; poster: string | null; ids: string[] };

const isStr = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '';

const sportCatalog = (addon: Addon) => addon.catalogs.find((c) => c.type === 'sport');

export function sportsAddon(addons: Addon[]): Addon | null {
  return addons.find((a) => sportCatalog(a)) ?? null;
}

export function parseSports(data: unknown): SportsItem[] {
  const metas = (data as { metas?: unknown } | null)?.metas;
  if (!Array.isArray(metas)) return [];
  return metas.flatMap((m): SportsItem[] => {
    const o = (m ?? {}) as Record<string, unknown>;
    if (!isStr(o.id) || !isStr(o.name)) return [];
    return [
      {
        id: o.id,
        name: o.name.trim(),
        poster: isStr(o.poster) && /^https?:\/\//i.test(o.poster) ? o.poster : null,
        when: isStr(o.releaseInfo) ? o.releaseInfo : null,
        genres: Array.isArray(o.genres) ? o.genres.filter(isStr) : [],
      },
    ];
  });
}

/** The addon lists channels and matches together. */
export const isChannel = (item: SportsItem) => item.id.startsWith('leaf:');

export type Sport = { sport: string; matches: SportsItem[]; channels: SportsItem[] };

/** One section per sport: football first, the channels of several sports last. */
export function bySport(items: SportsItem[]): Sport[] {
  const sports = new Map<string, Sport>();
  for (const item of items) {
    const sport = item.genres[0] ?? 'Sports';
    const found = sports.get(sport) ?? { sport, matches: [], channels: [] };
    (isChannel(item) ? found.channels : found.matches).push(item);
    sports.set(sport, found);
  }
  const place = (s: Sport) => (s.sport === 'Football' ? 0 : s.sport === 'Sports' ? 2 : 1);
  return [...sports.values()].sort((a, b) => place(a) - place(b) || a.sport.localeCompare(b.sport));
}

const QUALITY_WORDS = /\b(4k|uhd|fhd|hd|hq|sd|hevc|h265|h264|premium|1080p?|720p?)\b/gi;

/** `BEIN SPORTS 1 FHD (1)` and `beIN Sports 1 HD` are the same channel. */
export function channelName(name: string): string {
  const bare = name
    .replace(/\[[^\]]*\]|\([^)]*\)/g, ' ')
    .replace(QUALITY_WORDS, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^:\s*/, '');
  return bare || name.trim();
}

/** How good a source's label says it is, for playing in this browser. Higher is better. */
export function qualityScore(label: string, canPlayHevc: boolean): number {
  const has = (re: RegExp) => re.test(label);
  let score = 50;
  if (has(/\b(fhd|1080p?)\b|x1080\b/i)) score = 90;
  else if (has(/\b(4k|uhd|2160p?)\b/i)) score = 70;
  else if (has(/\b(hd|hq|720p?)\b|x720\b/i)) score = 75;
  else if (has(/\bsd\b|\b480p?\b/i)) score = 30;
  if (has(/low quality/i)) score -= 40;
  if (!canPlayHevc && has(/\b(hevc|h265)\b/i)) score -= 60;
  return score;
}

export function groupChannels(items: SportsItem[], canPlayHevc: boolean): Channel[] {
  const groups = new Map<string, SportsItem[]>();
  for (const item of items) {
    const key = channelName(item.name).toUpperCase();
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  return [...groups.values()]
    .map((versions) => {
      const best = [...versions].sort(
        (a, b) => qualityScore(b.name, canPlayHevc) - qualityScore(a.name, canPlayHevc),
      );
      return {
        name: channelName(best[0]!.name),
        poster: best.find((v) => v.poster)?.poster ?? null,
        ids: best.map((v) => v.id),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Addons also list tips, offers and locked sources as if they were video. */
const isVideo = (s: AddonStream) =>
  s.kind === 'direct' && /\.(m3u8|mp4|webm)(\?|$)/i.test(s.href) && !s.name?.includes('🔒');

/**
 * Splits what an addon offers into what plays here (best first) and the pages it wants opened
 * instead (an ad, a donation or an upgrade that unlocks the channel, its own player…).
 */
export function rankSources(
  streams: AddonStream[],
  { canPlayHevc, secure }: { canPlayHevc: boolean; secure: boolean },
): { playable: AddonStream[]; external: AddonStream[] } {
  const unique = [...new Map(streams.map((s) => [s.href, s])).values()];
  const score = (s: AddonStream) =>
    qualityScore(`${s.name ?? ''} ${s.title ?? ''}`, canPlayHevc) -
    // Needs headers a web page can't send, or plain http inside an https page.
    (s.notWebReady ? 25 : 0) -
    (secure && s.href.startsWith('http:') ? 25 : 0);
  return {
    playable: unique.filter(isVideo).sort((a, b) => score(b) - score(a)),
    external: unique.filter((s) => !isVideo(s) && s.kind !== 'torrent'),
  };
}

/** Mbit/s a source needs: what it says, else what its picture size usually takes. */
export function bitrateOf(s: AddonStream): number {
  const text = `${s.name ?? ''} ${s.title ?? ''}`;
  const said = Number(/([\d.]+)\s*Mbps/i.exec(text)?.[1]);
  if (said > 0) return said;
  if (/\b(4k|uhd|2160p?)\b|x2160\b/i.test(text)) return 16;
  if (/\b(fhd|1080p?)\b|x1080\b/i.test(text)) return 8;
  if (/\b(hd|720p?)\b|x720\b/i.test(text)) return 4;
  return 3;
}

/** How much of the line a video may take and still play without stopping. */
const SHARE = 0.7;

/**
 * The order to try sources in on a connection of this speed (given best picture first): those
 * it can keep up with, then the others, the lightest first.
 */
export function forSpeed(streams: AddonStream[], mbps: number): AddonStream[] {
  const fits = (s: AddonStream) => bitrateOf(s) <= mbps * SHARE;
  return [
    ...streams.filter(fits),
    ...streams.filter((s) => !fits(s)).sort((a, b) => bitrateOf(a) - bitrateOf(b)),
  ];
}

/** What is on now. */
export async function fetchLive(addon: Addon, signal?: AbortSignal): Promise<SportsItem[]> {
  const url = resourceUrl(addon.manifest_url, 'catalog', 'sport', sportCatalog(addon)!.id);
  return parseSports(await addonGet(url, signal, 30_000));
}

/** The sources of several ids at once; one that fails doesn't take the others with it. */
export async function fetchSources(
  addon: Addon,
  ids: string[],
  signal?: AbortSignal,
): Promise<AddonStream[]> {
  const replies = await Promise.allSettled(
    ids.map((id) =>
      addonGet(resourceUrl(addon.manifest_url, 'stream', 'sport', id), signal, 30_000),
    ),
  );
  if (replies.every((r) => r.status === 'rejected')) throw new Error('No source answered');
  return replies.flatMap((r) => (r.status === 'fulfilled' ? parseStreams(r.value) : []));
}
