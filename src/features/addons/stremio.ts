/**
 * Talking to installed Stremio-style addons from the browser: building resource
 * URLs, checking what an addon supports, and validating catalog / stream replies.
 * Protocol: https://github.com/Stremio/stremio-addon-sdk/tree/master/docs/protocol.md
 */
import type { Addon, AddonCatalog } from '@/lib/database.types';
import type { MediaKind } from '@/lib/tmdb/types';

export type StremioType = 'movie' | 'series';
/** Catalog types we can list. `tv` (live channels) is only shown in the TV shows section. */
export type CatalogType = StremioType | 'tv';
export const stremioType = (kind: MediaKind): StremioType => (kind === 'tv' ? 'series' : 'movie');

/** `https://x.com/cfg/manifest.json` → `https://x.com/cfg` */
export function addonBaseUrl(manifestUrl: string): string {
  const url = new URL(manifestUrl);
  url.pathname = url.pathname.replace(/\/manifest\.json$/, '');
  url.search = '';
  url.hash = '';
  return url.toString().replace(/\/+$/, '');
}

export function resourceUrl(
  manifestUrl: string,
  resource: 'catalog' | 'stream' | 'meta' | 'subtitles',
  type: string,
  id: string,
  /** Extra args (e.g. `videoHash` for subtitles), sent as the protocol's extra segment. */
  extra?: Record<string, string | number | null | undefined>,
): string {
  const base = `${addonBaseUrl(manifestUrl)}/${resource}/${encodeURIComponent(type)}/${encodeURIComponent(id)}`;
  const args = Object.entries(extra ?? {})
    .filter(([, v]) => v !== null && v !== undefined && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');
  return `${base}${args ? `/${args}` : ''}.json`;
}

const strings = (v: unknown): string[] | undefined =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : undefined;

/** Does this addon serve `resource` for `type` + `id`? Honours per-resource overrides. */
export function supports(
  manifest: Record<string, unknown>,
  resource: string,
  type: string,
  id: string,
): boolean {
  const resources = Array.isArray(manifest.resources) ? manifest.resources : [];
  for (const r of resources) {
    let types: string[] | undefined;
    let prefixes: string[] | undefined;
    if (r === resource) {
      types = strings(manifest.types);
      prefixes = strings(manifest.idPrefixes);
    } else if (r && typeof r === 'object' && (r as { name?: unknown }).name === resource) {
      const o = r as Record<string, unknown>;
      types = strings(o.types) ?? strings(manifest.types);
      prefixes = strings(o.idPrefixes) ?? strings(manifest.idPrefixes);
    } else {
      continue;
    }
    const typeOk = !types || types.includes(type);
    const idOk = !prefixes || prefixes.length === 0 || prefixes.some((p) => id.startsWith(p));
    if (typeOk && idOk) return true;
  }
  return false;
}

/**
 * Catalogs that show what is in someone's debrid account (a "TRB Watchlist", downloads,
 * "my library"…): personal files with names like "Delete all files", not titles to browse.
 */
export const isAccountCatalog = (c: Pick<AddonCatalog, 'id' | 'name'>): boolean =>
  /watch-?list|my[ _-]?(library|list|files|downloads)|\bdownloads?\b|\bhistory\b|\blibrary\b/i.test(
    `${c.id} ${c.name ?? ''}`,
  );

/**
 * Catalogs that can be shown as a plain row: movie/series, no required input, and not
 * the contents of a debrid account.
 */
export function listableCatalogs(
  addon: Addon,
  types: readonly CatalogType[] = ['movie', 'series'],
): AddonCatalog[] {
  if (!addon.resources.includes('catalog')) return [];
  const found = addon.catalogs.filter(
    (c) =>
      (types as readonly string[]).includes(c.type) && !c.extraRequired && !isAccountCatalog(c),
  );
  // An addon that serves live TV (MediaFusion) may not list its channels in the manifest.
  if (types.includes('tv') && !found.length && addon.types?.includes('tv')) {
    return [{ type: 'tv', id: LIVE_TV_CATALOG, name: null }];
  }
  return found;
}

/** The catalog id MediaFusion answers live TV with, even when its manifest doesn't list it. */
export const LIVE_TV_CATALOG = 'live_tv';

/** Live TV is shown for Portugal only: "PT: RTP 1", "Pt: Sport TV", or RTP's own channels. */
export const isPortugueseChannel = (name: string) =>
  /^\s*pt\s*:/i.test(name) || /^\s*rtp\b/i.test(name);

const isStr = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '';
const httpUrl = (v: unknown): string | null => (isStr(v) && /^https?:\/\//i.test(v) ? v : null);

// ─── Catalog ──────────────────────────────────────────────────────────────────

export type MetaPreview = {
  id: string;
  type: string;
  name: string;
  poster: string | null;
  releaseInfo: string | null;
  imdbRating: number | null;
};

export function parseMetas(data: unknown, limit = 30): MetaPreview[] {
  const metas = (data as { metas?: unknown } | null)?.metas;
  if (!Array.isArray(metas)) return [];
  const seen = new Set<string>();
  const out: MetaPreview[] = [];
  for (const m of metas) {
    if (!m || typeof m !== 'object') continue;
    const o = m as Record<string, unknown>;
    if (!isStr(o.id) || !isStr(o.name) || seen.has(o.id)) continue;
    seen.add(o.id);
    const rating = Number(o.imdbRating);
    out.push({
      id: o.id,
      type: isStr(o.type) ? o.type : '',
      name: o.name,
      poster: httpUrl(o.poster),
      releaseInfo:
        isStr(o.releaseInfo) || typeof o.releaseInfo === 'number' ? String(o.releaseInfo) : null,
      imdbRating: Number.isFinite(rating) && rating > 0 ? rating : null,
    });
    if (out.length >= limit) break;
  }
  return out;
}

/** IMDb ids can be opened on our own details page (via TMDB's /find). */
export const imdbIdOf = (id: string): string | null => /^tt\d{1,10}$/.exec(id)?.[0] ?? null;

// ─── Streams ──────────────────────────────────────────────────────────────────

export type StreamSubtitle = {
  url: string;
  lang: string;
  /** 'hash': made for this exact file (OpenSubtitles hash match), so in sync with it. */
  match?: 'hash';
  /** File name it was uploaded as: tells which release it was timed for. */
  fileName?: string;
  /** Frame rate it was timed for (OpenSubtitles `fpsMilli`). */
  fps?: number;
};

export type AddonStream = {
  href: string;
  /** 'direct' plays in the browser; 'external' opens another site/app; 'torrent' needs a streaming server. */
  kind: 'direct' | 'external' | 'torrent';
  name: string | null;
  title: string | null;
  /** Torrent only. */
  torrent?: { infoHash: string; fileIdx: number | null; trackers: string[] };
  /** Addon says the file won't play in a browser as-is. */
  notWebReady?: boolean;
  /** Same group across episodes = same release; used to keep the next episode consistent. */
  bingeGroup?: string;
  filename?: string;
  subtitles?: StreamSubtitle[];
};

/** Magnet link for an `infoHash` stream, with the addon's trackers (`sources: ["tracker:…"]`). */
export function magnetLink(infoHash: string, displayName: string | null, sources: unknown): string {
  const params = [`xt=urn:btih:${infoHash.toLowerCase()}`];
  if (displayName) params.push(`dn=${encodeURIComponent(displayName)}`);
  for (const src of Array.isArray(sources) ? sources : []) {
    if (typeof src === 'string' && src.startsWith('tracker:')) {
      params.push(`tr=${encodeURIComponent(src.slice('tracker:'.length))}`);
    }
  }
  return `magnet:?${params.join('&')}`;
}

/**
 * Normalises an addon's streams into links: http(s) URLs, external pages,
 * YouTube ids and torrents (as magnet links). Anything else is dropped.
 */
export function parseStreams(data: unknown): AddonStream[] {
  const streams = (data as { streams?: unknown } | null)?.streams;
  if (!Array.isArray(streams)) return [];
  return streams.flatMap((s): AddonStream[] => {
    if (!s || typeof s !== 'object') return [];
    const o = s as Record<string, unknown>;
    const name = isStr(o.name) ? o.name.trim() : null;
    const title = isStr(o.title)
      ? o.title.trim()
      : isStr(o.description)
        ? o.description.trim()
        : null;

    const hints = (o.behaviorHints ?? {}) as Record<string, unknown>;
    const extra: Partial<AddonStream> = {};
    if (hints.notWebReady === true) extra.notWebReady = true;
    if (isStr(hints.bingeGroup)) extra.bingeGroup = hints.bingeGroup;
    if (isStr(hints.filename)) extra.filename = hints.filename;
    const subs = parseSubtitleList(o.subtitles);
    if (subs.length) extra.subtitles = subs;

    const direct = httpUrl(o.url);
    if (direct) return [{ href: direct, kind: 'direct', name, title, ...extra }];
    const external = httpUrl(o.externalUrl);
    if (external) return [{ href: external, kind: 'external', name, title }];
    if (isStr(o.ytId) && /^[\w-]{6,20}$/.test(o.ytId)) {
      return [{ href: `https://www.youtube.com/watch?v=${o.ytId}`, kind: 'external', name, title }];
    }
    if (isStr(o.infoHash) && /^([a-f0-9]{40}|[a-z2-7]{32})$/i.test(o.infoHash)) {
      const dn = extra.filename ?? title?.split('\n')[0] ?? null;
      const trackers = (Array.isArray(o.sources) ? o.sources : [])
        .filter((x): x is string => typeof x === 'string' && x.startsWith('tracker:'))
        .map((x) => x.slice('tracker:'.length));
      const fileIdx =
        Number.isInteger(o.fileIdx) && (o.fileIdx as number) >= 0 ? (o.fileIdx as number) : null;
      return [
        {
          href: magnetLink(o.infoHash, dn, o.sources),
          kind: 'torrent',
          name,
          title,
          torrent: { infoHash: o.infoHash.toLowerCase(), fileIdx, trackers },
          ...extra,
        },
      ];
    }
    return [];
  });
}

/** `[{ url, lang }]` from a stream or a `subtitles` resource reply. */
export function parseSubtitleList(list: unknown): StreamSubtitle[] {
  if (!Array.isArray(list)) return [];
  return list.flatMap((x) => {
    if (!x || typeof x !== 'object') return [];
    const o = x as Record<string, unknown>;
    const href = httpUrl(o.url);
    if (!href) return [];
    const sub: StreamSubtitle = {
      url: href,
      lang: isStr(o.lang) ? o.lang.trim().toLowerCase() : 'und',
    };
    if (o.m === 'h') sub.match = 'hash';
    // Release name: OpenSubtitles says `subtitleFileName`; other addons use these.
    const name = [
      o.subtitleFileName,
      o.fileName,
      o.filename,
      o.releaseName,
      o.release,
      o.SubFileName,
    ].find((v): v is string => isStr(v) && v.trim() !== '');
    if (name) sub.fileName = name.trim();
    const fps = Number(o.fpsMilli) / 1000;
    if (fps > 5 && fps < 121) sub.fps = fps;
    return [sub];
  });
}

/** Stremio video id for a movie or one episode of a series. */
export function videoId(imdbId: string, episode?: { season: number; episode: number }): string {
  return episode ? `${imdbId}:${episode.season}:${episode.episode}` : imdbId;
}

// ─── Fetch ────────────────────────────────────────────────────────────────────

export async function addonGet(
  url: string,
  signal?: AbortSignal,
  timeoutMs = 12_000,
): Promise<unknown> {
  const timeout = AbortSignal.timeout(timeoutMs);
  const res = await fetch(url, {
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) throw new Error(`Addon request failed (${res.status})`);
  return res.json();
}
