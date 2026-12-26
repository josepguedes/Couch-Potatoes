/**
 * Getting playback going before and right after Play is pressed: the ranking context,
 * warming the chosen server up on hover, and checking which direct links answer.
 */
import type { QueryClient } from '@tanstack/react-query';
import { raceTorrents } from '@/features/addons/streamingServer';
import { fetchSubtitles, languageRank, normalizeLang, priorityLanguages } from './subtitles';
import { scoreSubtitle } from './subtitleMatch';
import type { StreamSubtitle } from '@/features/addons/stremio';
import { startingAudio, wantedAudioOf } from './audioTrack';
import { getFailed, getPreferred } from './cache';
import { estimateBandwidth, mediaSupport } from './device';
import {
  isPlayable,
  isDebridLink,
  raceGroup,
  rankStreams,
  type Candidate,
  type RankedStream,
} from './ranking';

export const titleKeyOf = (kind: string, tmdbId: number) => `${kind}:${tmdbId}`;

/** What the ranking needs to know about this browser, connection and title. */
export function rankContextFor(
  titleKey: string,
  runtimeMin: number | null | undefined,
  originalLanguage?: string | null,
) {
  const preferred = getPreferred(titleKey);
  return {
    bandwidthMbps: estimateBandwidth(),
    ...mediaSupport(),
    preferredHref: preferred?.href ?? null,
    bingeGroup: preferred?.bingeGroup ?? null,
    fingerprint: preferred?.fp ?? null,
    runtimeMin: runtimeMin ?? null,
    wantedAudio: wantedAudioOf(startingAudio(titleKey), originalLanguage),
  };
}

const warmed = new Set<string>();

/**
 * Called when the pointer reaches Play: loads the player code, and opens the torrents
 * the player will race (or connects to the direct link's host) so the start is instant.
 */
export function warmUp(opts: {
  titleKey: string;
  runtimeMin?: number | null;
  originalLanguage?: string | null;
  streams: Candidate[] | undefined;
  serverUrl: string;
  serverAvailable: boolean;
}): void {
  void import('./Player');
  if (!opts.streams?.length) return;
  const ranked = rankStreams(opts.streams, {
    ...rankContextFor(opts.titleKey, opts.runtimeMin, opts.originalLanguage),
    serverAvailable: opts.serverAvailable,
    failed: getFailed(),
  });
  const best = ranked.find(isPlayable);
  if (!best || warmed.has(best.href)) return;
  warmed.add(best.href);

  if (best.kind === 'torrent' && opts.serverAvailable) {
    const group = raceGroup(ranked, best).filter((s) => s.torrent);
    void raceTorrents(opts.serverUrl, group.map(toTorrentCandidate)).catch(() => {
      warmed.delete(best.href);
    });
  } else if (best.kind === 'direct') {
    try {
      const link = document.createElement('link');
      link.rel = 'preconnect';
      link.href = new URL(best.href).origin;
      document.head.append(link);
    } catch {
      // not a URL we can preconnect to
    }
  }
}

/**
 * Downloads the subtitle files most likely to be wanted (the viewer's language, best match
 * for the chosen source first) into the query cache the player reads, so they show with no
 * wait once the video starts. Failures are ignored: the player looks again by itself.
 */
export function preloadSubtitleFiles(
  queryClient: QueryClient,
  subs: StreamSubtitle[] | undefined,
  opts: {
    uiLang: string;
    preferredLang: string;
    fileName?: string | null;
    serverUrl: string | null;
  },
  count = 3,
): void {
  if (!subs?.length || opts.preferredLang === '') return;
  const want = normalizeLang(opts.preferredLang || opts.uiLang);
  const inLang = (l: string) => (s: StreamSubtitle) =>
    normalizeLang(s.lang) === l || normalizeLang(s.lang).startsWith(`${l}-`);
  // The wanted language; when the title has none, Portuguese and English, in that order.
  const pool =
    [want, ...priorityLanguages(opts.uiLang)]
      .map((l) => subs.filter(inLang(l)))
      .find((list) => list.length > 0) ?? [];
  const best = pool
    .map((s) => ({ s, m: scoreSubtitle(s, { fileName: opts.fileName }) }))
    .sort(
      (a, b) =>
        b.m.score - a.m.score ||
        languageRank(a.s.lang, opts.uiLang) - languageRank(b.s.lang, opts.uiLang),
    )
    .slice(0, count);
  for (const { s } of best) {
    void queryClient
      .prefetchQuery({
        queryKey: ['subtitle-file', s.url],
        queryFn: ({ signal }) => fetchSubtitles(s.url, opts.serverUrl, signal),
        staleTime: Infinity,
      })
      .catch(() => undefined);
  }
}

export const toTorrentCandidate = (s: RankedStream) => ({
  ...s.torrent!,
  filename: s.filename ?? null,
});

/**
 * Does the host answer? Resolves on the response headers (the body is not
 * downloaded). Hosts without CORS are checked in `no-cors` mode, where only network
 * failures (DNS, refused, timeout) can be seen.
 */
async function reachable(url: string, signal: AbortSignal): Promise<boolean> {
  const ctrl = new AbortController();
  const both = AbortSignal.any([signal, ctrl.signal]);
  try {
    const res = await fetch(url, { signal: both, cache: 'no-store' });
    return res.ok;
  } catch {
    if (signal.aborted) return false;
    try {
      await fetch(url, { mode: 'no-cors', signal: both, cache: 'no-store' });
      return true;
    } catch {
      return false;
    }
  } finally {
    ctrl.abort(); // stop the body download
  }
}

/**
 * Probes direct links at once and returns the one to play: the first choice while it
 * answers within `patienceMs`, else the best-ranked one that answered. `dead` lists
 * links that failed outright.
 */
export async function pickReachable(
  group: RankedStream[],
  signal: AbortSignal,
  patienceMs = 4000,
): Promise<{ pick: RankedStream; dead: string[] }> {
  const results: (boolean | undefined)[] = group.map(() => undefined);
  const probes = group.map((s, i) =>
    // Asking a debrid link makes the service add a torrent to the account, and the browser
    // can't read its answer anyway (no CORS), which looked like a dead link. The video
    // element plays it fine, and a bad one is caught when it fails to start.
    (isDebridLink(s) ? Promise.resolve(true) : reachable(s.href, signal)).then((ok) => {
      results[i] = ok;
      return ok;
    }),
  );
  const timeout = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
  await Promise.race([probes[0], timeout(patienceMs)]);
  if (results[0] === undefined) {
    // The first choice is slow: give the others a moment, then take any that answered.
    await Promise.race([Promise.all(probes.slice(1)), timeout(1000)]);
  }
  const dead = group.filter((_, i) => results[i] === false).map((s) => s.href);
  const firstOk = group.find((_, i) => results[i] === true);
  const pick =
    results[0] === true
      ? group[0]!
      : (firstOk ?? group.find((_, i) => results[i] !== false) ?? group[0]!);
  return { pick, dead };
}
