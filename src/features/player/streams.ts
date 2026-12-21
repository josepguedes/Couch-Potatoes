import { OPENSUBTITLES_MANIFEST, searchSubtitles, type FileMatch } from './subtitleSearch';
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useEnabledAddons } from '@/features/addons/hooks';
import { stremioType, supports, videoId, type StreamSubtitle } from '@/features/addons/stremio';
import { checkServer, getServerUrl } from '@/features/addons/streamingServer';
import { inDesktopApp } from '@/lib/desktop';
import { mark, seconds } from './diagnostics';
import { searchSources } from './sourceSearch';
import type { Addon } from '@/lib/database.types';
import type { MediaKind } from '@/lib/tmdb/types';
import { getCachedStreams, setCachedStreams } from './cache';
import type { Candidate } from './ranking';

export type EpisodeRef = { season: number; episode: number };

export const videoKeyOf = (kind: MediaKind, imdbId: string, ep?: EpisodeRef | null) =>
  `${stremioType(kind)}:${videoId(imdbId, ep ?? undefined)}`;

export const addonsVersion = (addons: Addon[]) =>
  addons.map((a) => `${a.id}@${a.updated_at}`).join(',');

/** How long slower addons are waited for once there is something to play. */
const SOURCE_GRACE_MS = 2_500;

async function findStreams(
  addons: Addon[],
  kind: MediaKind,
  id: string,
  signal: AbortSignal,
  filtered = true,
  /** Given: don't wait for slow addons, and hand over their sources here when they come. */
  onLate?: (streams: Candidate[], complete: boolean) => void,
): Promise<{ streams: Candidate[]; complete: boolean }> {
  const found = await searchSources(addons, stremioType(kind), id, {
    signal,
    filtered,
    graceMs: onLate && SOURCE_GRACE_MS,
  });
  const { streams, reports } = found;
  if (onLate)
    void found.late?.then((full) => {
      mark(`sources: the rest arrived, ${full.streams.length} in total`);
      onLate(full.streams, !full.reports.some((r) => r.error));
    });
  for (const r of reports)
    mark(
      `sources: ${r.name}: ${r.count} in ${(r.ms / 1000).toFixed(1)} s, ${r.requests} request(s)` +
        (r.error ? `, ${r.error}` : ''),
    );
  const failed = reports.some((r) => r.error);
  if (streams.length === 0 && failed) throw new Error('All addons failed');
  return { streams, complete: !failed };
}

/** Sources of one more id (see `Alternatives`): what a report adds when the first id was wrong. */
export async function fetchStreamsForId(
  addons: Addon[],
  kind: MediaKind,
  id: string,
  signal: AbortSignal,
): Promise<Candidate[]> {
  return (await findStreams(addons, kind, id, signal).catch(() => null))?.streams ?? [];
}

/** Other ids to try for a video (see addons/videoIds.ts): asked only when the first finds nothing. */
export type Alternatives = (signal: AbortSignal) => Promise<string[]>;

/**
 * Every source of one title, for checks that only need to know whether there is one: one
 * request per addon, so looking through a list of titles doesn't flood them.
 */
export async function fetchAllStreams(
  addons: Addon[],
  kind: MediaKind,
  imdbId: string,
  ep: EpisodeRef | null,
  signal: AbortSignal,
): Promise<Candidate[]> {
  return (await findStreams(addons, kind, videoId(imdbId, ep ?? undefined), signal, false)).streams;
}

/**
 * Every stream for a movie / episode from all enabled addons. Seeded from the local
 * cache so Play starts at once; refreshed in the background when older than 30 min.
 * `alternatives` are the other ids Stremio may know the video by (Cinemeta's IMDb id, its
 * episode numbering), tried one after another when the first finds nothing.
 */
export function useStreams(
  kind: MediaKind,
  imdbId: string | null | undefined,
  ep: EpisodeRef | null,
  alternatives?: Alternatives,
) {
  const { data: addons = [], isPending: addonsPending } = useEnabledAddons();
  const key = imdbId ? videoKeyOf(kind, imdbId, ep) : null;
  const cached = useMemo(() => (key ? getCachedStreams(key) : null), [key]);

  const queryClient = useQueryClient();

  return useQuery({
    queryKey: ['streams', key, addonsVersion(addons)],
    queryFn: async ({ signal }) => {
      const queryKey = ['streams', key, addonsVersion(addons)];
      let found = await findStreams(
        addons,
        kind,
        videoId(imdbId!, ep ?? undefined),
        signal,
        true,
        (streams, complete) => {
          if (signal.aborted || !streams.length) return;
          if (complete) setCachedStreams(key!, streams);
          // After the first answer is in place, however fast the rest was.
          setTimeout(() => queryClient.setQueryData(queryKey, streams));
        },
      );
      if (found.streams.length === 0 && alternatives) {
        const others = (await alternatives(signal).catch(() => [])).slice(0, 4);
        for (const id of others) {
          found = await findStreams(addons, kind, id, signal).catch(() => found);
          if (found.streams.length) break;
        }
      }
      // A list with an addon missing isn't kept for next time.
      if (found.streams.length && found.complete) setCachedStreams(key!, found.streams);
      return found.streams;
    },
    enabled: Boolean(key) && !addonsPending,
    initialData: cached?.streams,
    initialDataUpdatedAt: cached?.at,
    // "No source" is asked again next time; a good list is good for half an hour.
    staleTime: (q) => (q.state.data?.length ? 30 * 60 * 1000 : 0),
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
    // "Not there" is never trusted for long: on a slow PC the desktop app's server is still
    // starting (antivirus checking it) when the page first asks.
    staleTime: (q) => (q.state.data ? 5 * 60 * 1000 : 0),
    refetchInterval: (q) => (q.state.data === false ? (inDesktopApp ? 3_000 : 30_000) : false),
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
  const started = Date.now();
  const { subs, reports } = await searchSubtitles(urls, type, id, match, { signal });
  const failed = reports.filter((r) => r.error).length;
  mark(
    `subtitle list: ${subs.length} in ${seconds(started)}${failed ? `, ${failed} addon(s) failed` : ''}`,
  );
  // Nobody answered is not "there are no subtitles": it is asked again.
  if (!subs.length && failed && failed === reports.length) throw new Error('Subtitles failed');
  if (failed) incomplete.add(subs);
  return subs;
}

/** Lists with an addon missing: asked again, to complete them. */
const incomplete = new WeakSet<StreamSubtitle[]>();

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

/**
 * Subtitles for the video under its main id and under the others Stremio may know it by:
 * the main id is asked at once; the others (found in the background, never waited for
 * longer than a few seconds) add what only they have.
 */
async function subtitlesAcrossIds(
  addons: Addon[],
  type: string,
  id: string,
  match: FileMatch | null,
  signal: AbortSignal,
  alternatives?: Alternatives,
): Promise<StreamSubtitle[]> {
  const main = fetchSubtitleList(subtitleAddonUrls(addons, type, id), type, id, match, signal);
  if (!alternatives) return main;
  const others = Promise.race([
    alternatives(signal).catch(() => []),
    new Promise<string[]>((r) => setTimeout(() => r([]), 6_000)),
  ]).then((ids) =>
    Promise.all(
      ids
        .slice(0, 3)
        .map((alt) =>
          fetchSubtitleList(subtitleAddonUrls(addons, type, alt), type, alt, null, signal).catch(
            () => [],
          ),
        ),
    ),
  );
  const [first, rest] = await Promise.all([main, others]);
  const all = mergeSubtitleLists(first, rest.flat()) ?? first;
  if (incomplete.has(first)) incomplete.add(all);
  return all;
}

/** Starts loading a title's subtitle list (and shares it with the player's own request). */
export function prefetchSubtitles(
  queryClient: QueryClient,
  addons: Addon[],
  kind: MediaKind,
  imdbId: string,
  ep: EpisodeRef | null,
  alternatives?: Alternatives,
) {
  const type = stremioType(kind);
  const id = videoId(imdbId, ep ?? undefined);
  return queryClient.fetchQuery({
    queryKey: subtitlesQueryKey(type, id, addons),
    queryFn: ({ signal }) => subtitlesAcrossIds(addons, type, id, null, signal, alternatives),
    staleTime: (q) => listStaleTime(q.state.data),
  });
}

const listStaleTime = (subs: StreamSubtitle[] | undefined) =>
  subs?.length && !incomplete.has(subs) ? 60 * 60 * 1000 : 0;

export function useAddonSubtitles(
  kind: MediaKind,
  imdbId: string,
  ep: EpisodeRef | null,
  match: FileMatch | null = null,
  enabled = true,
  alternatives?: Alternatives,
) {
  const { data: addons = [], isPending } = useEnabledAddons();
  const type = stremioType(kind);
  const id = videoId(imdbId, ep ?? undefined);
  const queryClient = useQueryClient();

  return useQuery({
    queryKey: subtitlesQueryKey(type, id, addons, match),
    queryFn: async ({ signal }) => {
      const found = await subtitlesAcrossIds(addons, type, id, match, signal, alternatives);
      // Asking again never takes away what was already listed.
      const before = queryClient.getQueryData<StreamSubtitle[]>(
        subtitlesQueryKey(type, id, addons, match),
      );
      const all = mergeSubtitleLists(found, before) ?? found;
      if (incomplete.has(found)) incomplete.add(all);
      return all;
    },
    enabled: !isPending && enabled,
    // No subtitles is asked again next time; a list is good for an hour.
    staleTime: (q) => listStaleTime(q.state.data),
    // Addons that didn't answer (a slow PC busy starting the video): ask again while watching,
    // soon at first, and never give up while there is nothing to show.
    refetchInterval: (q) => {
      const { data, dataUpdateCount, errorUpdateCount } = q.state;
      const tries = dataUpdateCount + errorUpdateCount;
      if (!data?.length) return tries < 6 ? 8_000 : 30_000;
      return incomplete.has(data) && tries < 5 ? 10_000 : false;
    },
    retry: 1,
  });
}
