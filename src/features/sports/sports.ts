/**
 * Live sport from the installed Stremio-style addons: those of type `sport` (the matches on now
 * and channels) and the sports catalogs of live TV ones (type `tv`, channels only), with the order
 * in which their sources are worth trying.
 */
import { isWrongFeed } from './wrongFeeds';
import {
  addonGet,
  parseStreams,
  resourceUrl,
  supports,
  type AddonStream,
} from '@/features/addons/stremio';
import type { Addon } from '@/lib/database.types';
import { withGuide, type Guided, type Programme } from './guide';

export type SportsItem = {
  id: string;
  name: string;
  poster: string | null;
  /** A wide picture, for a card wider than tall, when the addon has one. */
  banner?: string | null;
  /** The channel's own logo, when the addon has one. */
  logo?: string | null;
  when: string | null;
  genres: string[];
  /** From a live TV addon, where everything is a channel. */
  channel?: boolean;
  /** Where a match's sources are asked, when not only under its own id. */
  ids?: string[];
  /** What a channel of the guide shows, when the addon sent it. */
  programmes?: Programme[];
  /** A match made from the calendar: when its player opens (before that, a countdown). */
  opensAt?: number;
  /** The crests of a match made from the calendar, drawn when it has no picture. */
  logos?: string[];
};

/** One card of a channel: every version of it the addon lists, the best one first. */
export type Channel = { name: string; poster: string | null; ids: string[] };

const isStr = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '';

/** The sports catalogs of a live TV addon, by id, and the sport each is shown under. */
const TV_SPORTS: Partial<Record<string, string>> = {
  football: 'Football',
  basketball: 'Basketball',
  baseball: 'Baseball',
  cricket: 'Cricket',
  motorsports: 'Motorsport',
  combat_sports: 'Fight',
  // The mixed one last: a channel also listed under its own sport stays there.
  sports: 'Sports',
};

/** TvVoo lists every channel of a country in one catalog: only those of sport are taken. */
const COUNTRY_CATALOG = /^vavoo_tv_/;
const SPORT_CHANNEL = /sport|dazn|benfica|eleven|\btvi\b/i;

const sportCatalog = (addon: Addon) => addon.catalogs.find((c) => c.type === 'sport');

function tvCatalogs(addon: Addon) {
  const order = Object.keys(TV_SPORTS);
  return addon.catalogs
    .filter(
      (c) =>
        c.type === 'tv' && !c.extraRequired && (order.includes(c.id) || COUNTRY_CATALOG.test(c.id)),
    )
    .sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
}

/** PlavioLive keeps its own catalogs, shown apart in a section of its own. */
const SHELF = /^plaviohd-/;
/** Those that only repeat what the narrower ones list. */
const MIXED = new Set(['plaviohd-live-tv', 'plaviohd-live-pluto']);
const SPORT_SHELF =
  /cricket|football|tennis|sports|basketball|hockey|baseball|rugby|golf|fight|afl|darts|billiards/;

const shelfCatalogs = (addon: Addon) =>
  addon.catalogs.filter((c) => c.type === 'tv' && SHELF.test(c.id) && !MIXED.has(c.id));

export const shelfAddon = (addons: Addon[]) => addons.find((a) => shelfCatalogs(a).length);

export function sportsAddons(addons: Addon[]): Addon[] {
  return addons.filter((a) => sportCatalog(a) || tvCatalogs(a).length || shelfCatalogs(a).length);
}

export type Shelf = { id: string; name: string; items: SportsItem[] };

/**
 * Every catalog of the addon that has something now, sport first. Nothing is listed twice: an
 * item stays in the first that has it.
 */
export async function fetchShelves(addon: Addon, signal?: AbortSignal): Promise<Shelf[]> {
  // The narrow ones before those that gather several.
  const rank = (id: string) => (!SPORT_SHELF.test(id) ? 2 : /sportsfree$/.test(id) ? 1 : 0);
  const catalogs = shelfCatalogs(addon).sort((a, b) => rank(a.id) - rank(b.id));
  const replies = await Promise.allSettled(
    catalogs.map((c) =>
      addonGet(resourceUrl(addon.manifest_url, 'catalog', 'tv', c.id), signal, 30_000),
    ),
  );
  if (replies.every((r) => r.status === 'rejected')) throw new Error('No catalog answered');
  const seen = new Set<string>();
  return catalogs.flatMap((c, i): Shelf[] => {
    const reply = replies[i]!;
    if (reply.status !== 'fulfilled') return [];
    const items = parseSports(reply.value)
      .filter((m) => !seen.has(m.id) && Boolean(seen.add(m.id)))
      // `(FHD) : TSN 1 · SportsFree`: the provider is already the name of the catalog.
      .map((m) => ({ ...m, name: m.name.replace(/\s·\s[^·]+$/, '') }));
    return items.length ? [{ id: c.id, name: c.name ?? c.id, items }] : [];
  });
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
        banner: isStr(o.background) && /^https?:\/\//i.test(o.background) ? o.background : null,
        logo: isStr(o.logo) && /^https?:\/\//i.test(o.logo) ? o.logo : null,
        when: isStr(o.releaseInfo) ? o.releaseInfo : null,
        genres: Array.isArray(o.genres) ? o.genres.filter(isStr) : [],
      },
    ];
  });
}

/** The addon lists channels and matches together. */
export const isChannel = (item: SportsItem) => item.channel || item.id.startsWith('leaf:');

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

/** The channel a live source belongs to, by how its own title names it. */
export const sourceChannel = (s: AddonStream): string =>
  channelName(s.title ?? s.name ?? '').toUpperCase();

/** A live TV stream: HLS even when its link doesn't end in `.m3u8`. */
type SportStream = AddonStream & { live?: boolean };

const OFFLINE = /\b(offline|unavailable|not available|geo-?blocked|no stream)\b/i;

/** Addons also list tips, offers and locked sources as if they were video. */
const isVideo = (s: SportStream) =>
  s.kind === 'direct' &&
  (s.live || /\.(m3u8|mp4|webm)(\?|$)/i.test(s.href)) &&
  !s.name?.includes('🔒') &&
  // The addon's own clip for a channel it can't open: not a broadcast to show.
  !OFFLINE.test(`${s.name ?? ''} ${s.title ?? ''}`);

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
    // The addon's own mark for a link it last found down.
    (s.name?.includes('🔴') ? 100 : 0) -
    (secure && s.href.startsWith('http:') ? 25 : 0);
  return {
    playable: unique
      .filter((s) => isVideo(s) && !isWrongFeed(s))
      .sort((a, b) => score(b) - score(a)),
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

/** How many pages of 100 channels are read from one catalog. */
const PAGES = 5;

/** The catalog of a day brings, beside the channels, what each one shows. */
export function parseGuide(data: unknown, sport: string): Guided[] {
  const reply = data as { metas?: unknown; metasDetailed?: unknown } | null;
  const metas = reply?.metasDetailed ?? reply?.metas;
  if (!Array.isArray(metas)) return [];
  return metas.flatMap((meta): Guided[] => {
    const [item] = parseSports({ metas: [meta] });
    if (!item) return [];
    const videos = (meta as { videos?: unknown }).videos;
    const programmes = (Array.isArray(videos) ? videos : []).flatMap((v): Programme[] => {
      const o = (v ?? {}) as Record<string, unknown>;
      const start = Date.parse(String(o.startTime));
      const end = Date.parse(String(o.endTime));
      return isStr(o.title) && end > start ? [{ title: o.title, start, end }] : [];
    });
    return [{ ...item, genres: [sport], channel: true, programmes }];
  });
}

async function fetchTvCatalog(addon: Addon, id: string, signal?: AbortSignal): Promise<Guided[]> {
  const country = COUNTRY_CATALOG.test(id);
  // A country's catalog has no guide to ask for by day.
  const date = country ? null : new Date().toISOString().slice(0, 10);
  const channels = new Map<string, Guided>();
  for (let page = 0; page < PAGES; page++) {
    const url = resourceUrl(addon.manifest_url, 'catalog', 'tv', id, {
      date,
      skip: page * 100 || null,
    });
    const found = parseGuide(await addonGet(url, signal, 30_000), TV_SPORTS[id] ?? 'Sports');
    const before = channels.size;
    for (const c of found) if (!country || SPORT_CHANNEL.test(c.name)) channels.set(c.id, c);
    if (country || found.length < 100 || channels.size === before) break;
  }
  return [...channels.values()];
}

/** What is on now; a catalog that fails doesn't take the others with it. */
export async function fetchLive(addons: Addon[], signal?: AbortSignal): Promise<SportsItem[]> {
  const listed = addons.flatMap((addon) => {
    const sport = sportCatalog(addon);
    if (!sport) return [];
    const url = resourceUrl(addon.manifest_url, 'catalog', 'sport', sport.id);
    return [addonGet(url, signal, 30_000).then(parseSports)];
  });
  const guided = addons.flatMap((addon) =>
    tvCatalogs(addon).map((c) => fetchTvCatalog(addon, c.id, signal)),
  );
  const [sports, tv] = await Promise.all([Promise.allSettled(listed), Promise.allSettled(guided)]);
  const asked = [...sports, ...tv];
  if (asked.length && asked.every((r) => r.status === 'rejected'))
    throw new Error('No catalog answered');
  const values = <T>(replies: PromiseSettledResult<T[]>[]) =>
    replies.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));
  const unique = <T extends SportsItem>(items: T[]) => {
    const seen = new Set<string>();
    return items.filter((m) => !seen.has(m.id) && Boolean(seen.add(m.id)));
  };
  const items = unique(values(sports));
  const channels = unique(values(tv));
  return [
    ...withGuide(
      items.filter((m) => !isChannel(m)),
      channels,
      Date.now(),
    ),
    ...items.filter(isChannel),
    ...channels,
  ];
}

/** Where an id's sources are asked: the addons that say they serve it. */
function sourceRequests(addons: Addon[], id: string) {
  const every = addons.map((addon) => ({ addon, type: sportCatalog(addon) ? 'sport' : 'tv' }));
  const claimed = every.filter((r) => supports(r.addon.manifest, 'stream', r.type, id));
  return claimed.length ? claimed : every;
}

/** Once one addon sent sources, how long the others have to send theirs, in ms. */
const LATE_MS = 1_500;

/**
 * The sources of several ids at once; one that fails doesn't take the others with it, and a
 * slow one doesn't hold them back.
 */
export async function fetchSources(
  addons: Addon[],
  ids: string[],
  signal?: AbortSignal,
  /** Told what each addon sent, as it arrives. */
  each?: (streams: AddonStream[]) => void,
): Promise<AddonStream[]> {
  const requests = ids.flatMap((id, at) =>
    sourceRequests(addons, id).map(async ({ addon, type }) => {
      const url = resourceUrl(addon.manifest_url, 'stream', type, id);
      const streams = parseStreams(await addonGet(url, signal, 20_000)).map((s) => ({ ...s, at }));
      return type === 'tv' ? streams.map((s) => ({ ...s, live: true })) : streams;
    }),
  );
  // In the order asked, whichever answered first.
  const found: AddonStream[][] = requests.map(() => []);
  let failures = 0;
  await new Promise<void>((done) => {
    let left = requests.length;
    let late: ReturnType<typeof setTimeout> | undefined;
    const finish = () => {
      clearTimeout(late);
      done();
    };
    if (!left) finish();
    requests.forEach((request, i) => {
      request
        .then(
          (streams) => {
            found[i] = streams;
            each?.(streams);
            if (streams.length) late ??= setTimeout(finish, LATE_MS);
          },
          () => failures++,
        )
        .finally(() => {
          if (--left === 0) finish();
        });
    });
  });
  if (requests.length && failures === requests.length) throw new Error('No source answered');
  return found.flat();
}
