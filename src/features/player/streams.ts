import { OPENSUBTITLES_MANIFEST, searchSubtitles, type FileMatch } from './subtitleSearch';
import { useQuery, type QueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useEnabledAddons } from '@/features/addons/hooks';
import {
  addonGet,
  parseStreams,
  resourceUrl,
  stremioType,
  supports,
  videoId,
  type StreamSubtitle,
} from '@/features/addons/stremio';
import { checkServer, getServerUrl } from '@/features/addons/streamingServer';
import { isTorrentio, strictTorrentioUrl } from '@/features/addons/torrentio';
import type { Addon } from '@/lib/database.types';
import type { MediaKind } from '@/lib/tmdb/types';
import { getCachedStreams, setCachedStreams } from './cache';
import type { Candidate } from './ranking';

export type EpisodeRef = { season: number; episode: number };

export const videoKeyOf = (kind: MediaKind, imdbId: string, ep?: EpisodeRef | null) =>
  `${stremioType(kind)}:${videoId(imdbId, ep ?? undefined)}`;

export const addonsVersion = (addons: Addon[]) =>
  addons.map((a) => `${a.id}@${a.updated_at}`).join(',');

export async function fetchAllStreams(
  addons: Addon[],
  kind: MediaKind,
  imdbId: string,
  ep: EpisodeRef | null,
  signal: AbortSignal,
): Promise<Candidate[]> {
  const type = stremioType(kind);
  const id = videoId(imdbId, ep ?? undefined);
  const sources = addons.filter((a) => supports(a.manifest, 'stream', type, id));
  const results = await Promise.allSettled(
    sources.map(async (addon) => {
      const ask = async (manifestUrl: string) =>
        parseStreams(await addonGet(resourceUrl(manifestUrl, 'stream', type, id), signal));
      let found: ReturnType<typeof parseStreams> = [];
      if (isTorrentio(addon)) {
        // Most-seeded first, without the releases that fail in a browser (remux, HDR, cam…).
        // If that leaves nothing, the viewer's own settings are asked instead.
        const strict = strictTorrentioUrl(addon.manifest_url);
        if (strict !== addon.manifest_url) found = await ask(strict).catch(() => []);
      }
      if (found.length === 0) found = await ask(addon.manifest_url);
      return found.map((s): Candidate => ({ ...s, source: addon.name }));
    }),
  );
  const streams = results.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));
  if (streams.length === 0 && results.some((r) => r.status === 'rejected')) {
    throw new Error('All addons failed');
  }
  return streams;
}

/**
 * Every stream for a movie / episode from all enabled addons. Seeded from the local
 * cache so Play starts at once; refreshed in the background when older than 30 min.
 */
export function useStreams(
  kind: MediaKind,
  imdbId: string | null | undefined,
  ep: EpisodeRef | null,
) {
  const { data: addons = [], isPending: addonsPending } = useEnabledAddons();
  const key = imdbId ? videoKeyOf(kind, imdbId, ep) : null;
  const cached = useMemo(() => (key ? getCachedStreams(key) : null), [key]);

  return useQuery({
    queryKey: ['streams', key, addonsVersion(addons)],
    queryFn: async ({ signal }) => {
      const streams = await fetchAllStreams(addons, kind, imdbId!, ep, signal);
      if (streams.length) setCachedStreams(key!, streams);
      return streams;
    },
    enabled: Boolean(key) && !addonsPending,
    initialData: cached?.streams,
    initialDataUpdatedAt: cached?.at,
    staleTime: 30 * 60 * 1000,
    retry: 1,
  });
}

/** Does any enabled addon serve streams for this kind of title? (Shows the Play button.) */
export function useHasStreamAddons(kind: MediaKind, imdbId: string | null | undefined): boolean {
  const { data: addons = [] } = useEnabledAddons();
  if (!imdbId) return false;
  const type = stremioType(kind);
  const probeId = kind === 'tv' ? `${imdbId}:1:1` : imdbId;
  return addons.some((a) => supports(a.manifest, 'stream', type, probeId));
}

export function useServerAvailable() {
  return useQuery({
    queryKey: ['streaming-server', getServerUrl()],
    queryFn: () => checkServer(getServerUrl()),
    staleTime: 5 * 60 * 1000,
    retry: false,
  });
}

export { OPENSUBTITLES_MANIFEST };
export type { FileMatch };

/** Manifest URLs of the subtitle addons for this video, plus OpenSubtitles. */
export function subtitleAddonUrls(addons: Addon[], type: string, id: string): string[] {
  const urls = addons
    .filter((a) => supports(a.manifest, 'subtitles', type, id))
    .map((a) => a.manifest_url);
  if (!urls.some((u) => u.includes('opensubtitles-v3.strem.io'))) urls.push(OPENSUBTITLES_MANIFEST);
  return urls;
}

/** Every addon's subtitle list for one video (failing addons are skipped, after a retry). */
export async function fetchSubtitleList(
  urls: string[],
  type: string,
  id: string,
  match: FileMatch | null,
  signal?: AbortSignal,
): Promise<StreamSubtitle[]> {
  return (await searchSubtitles(urls, type, id, match, { signal })).subs;
}

/**
 * Matched list first (its entries carry the match flags), then anything only the plain
 * list has: one addon failing the matched request mustn't hide its subtitles.
 */
export function mergeSubtitleLists(
  matched: StreamSubtitle[] | undefined,
  plain: StreamSubtitle[] | undefined,
): StreamSubtitle[] | undefined {
  if (!matched) return plain;
  if (!plain) return matched;
  const seen = new Set(matched.map((s) => s.url));
  return [...matched, ...plain.filter((s) => !seen.has(s.url))];
}

/**
 * Subtitles from addons that provide the `subtitles` resource, plus OpenSubtitles.
 * With `match` (the file's hash / size / name) the addons mark the ones made for that
 * exact file; without it the list comes faster but says nothing about sync.
 */
export const subtitlesQueryKey = (
  type: string,
  id: string,
  addons: Addon[],
  match: FileMatch | null = null,
) => ['subtitles', type, id, addonsVersion(addons), match] as const;

/** Starts loading a title's subtitle list (and shares it with the player's own request). */
export function prefetchSubtitles(
  queryClient: QueryClient,
  addons: Addon[],
  kind: MediaKind,
  imdbId: string,
  ep: EpisodeRef | null,
) {
  const type = stremioType(kind);
  const id = videoId(imdbId, ep ?? undefined);
  const urls = subtitleAddonUrls(addons, type, id);
  return queryClient.fetchQuery({
    queryKey: subtitlesQueryKey(type, id, addons),
    queryFn: ({ signal }) => fetchSubtitleList(urls, type, id, null, signal),
    staleTime: 60 * 60 * 1000,
  });
}

export function useAddonSubtitles(
  kind: MediaKind,
  imdbId: string,
  ep: EpisodeRef | null,
  match: FileMatch | null = null,
  enabled = true,
) {
  const { data: addons = [], isPending } = useEnabledAddons();
  const type = stremioType(kind);
  const id = videoId(imdbId, ep ?? undefined);
  const urls = subtitleAddonUrls(addons, type, id);

  return useQuery({
    queryKey: subtitlesQueryKey(type, id, addons, match),
    queryFn: ({ signal }) => fetchSubtitleList(urls, type, id, match, signal),
    enabled: !isPending && enabled,
    staleTime: 60 * 60 * 1000,
    retry: 1,
  });
}
