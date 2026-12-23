/**
 * Subtitle explorer: when the source playing has no subtitles in the viewer's language
 * that are in sync with it, look through the other sources for one that does and
 * switch to it (the player carries on from the same moment).
 *
 * Cheapest checks first:
 *  1. free: subtitles the addon sent with the stream, and OpenSubtitles files uploaded
 *     for the same release as the stream's file name;
 *  2. direct links: the server reads the file's subtitle tracks and its hash (128 KiB)
 *     and OpenSubtitles is asked for files made for that exact file;
 *  3. torrents (a couple at most, they cost bandwidth): the same once opened.
 * A few are checked at once and the first that has them wins.
 */
import { isDeviceServer } from './ondevice';
import { useEffect, useRef, useState } from 'react';
import { useEnabledAddons } from '@/features/addons/hooks';
import {
  fileHash,
  probeMedia,
  torrentStreamUrl,
  type MediaInfo,
} from '@/features/addons/streamingServer';
import { stremioType, videoId, type StreamSubtitle } from '@/features/addons/stremio';
import type { MediaKind } from '@/lib/tmdb/types';
import { isModestComputer } from './device';
import { mark, seconds } from './diagnostics';
import { isPlayable, parseStreamInfo, streamLabel, type RankedStream } from './ranking';
import { fetchSubtitleList, subtitleAddonUrls, type EpisodeRef } from './streams';
import { sourceHasSynced, streamMentions } from './subtitleMatch';
import { embeddedTrackLang } from './subtitles';

export type ExplorerState = 'idle' | 'exploring' | 'switched' | 'none';

const MAX_DIRECT = 5;
const MAX_TORRENTS = 2;
/** Sources looked at together. */
const AT_ONCE = 3;
const CHECK_TIMEOUT_MS = 40_000;
const TOTAL_TIMEOUT_MS = 120_000;

/** File name of a direct link: the addon's hint, else the last part of the URL. */
export function directFileName(s: { href: string; filename?: string }): string {
  if (s.filename) return s.filename;
  try {
    return decodeURIComponent(new URL(s.href).pathname.split('/').pop() ?? '');
  } catch {
    return '';
  }
}

export const embeddedLangs = (media: MediaInfo | null | undefined) => {
  const tracks = (media?.subtitles ?? []).filter((t) => !t.forced);
  return tracks.map((t) => embeddedTrackLang(t, tracks));
};

export function useSubtitleExplorer(p: {
  /** Wanted language (normalised), null when subtitles are off. */
  lang: string | null;
  kind: MediaKind;
  imdbId: string;
  ep: EpisodeRef | null;
  current: RankedStream | null;
  /** Does the source playing have synced subtitles in `lang`? null while finding out. */
  currentSynced: boolean | null;
  ranked: RankedStream[] | null;
  tried: ReadonlySet<string>;
  serverUrl: string;
  serverAvailable: boolean;
  /** Addon subtitles for the title (not matched to any file). */
  titleSubs: StreamSubtitle[] | undefined;
  /** The viewer picked the source by hand: leave it alone. */
  locked: boolean;
  /** The video is on screen: check one source at a time, leaving the connection to it. */
  onScreen: boolean;
  /** Switch to `href`; `url` is the opened torrent's stream URL, when we opened it. */
  onSwitch: (href: string, url?: string, fileName?: string) => void;
  /** Looked everywhere and found nothing (once per language + source). */
  onNone?: () => void;
}): ExplorerState {
  const { data: addons = [] } = useEnabledAddons();
  /** Outcome of the last run, for the language + source it ran for. */
  const [result, setResult] = useState<{ key: string; state: ExplorerState } | null>(null);
  /** Per language: sources already looked at (so it never goes round in circles). */
  const explored = useRef(new Map<string, Set<string>>());
  const latest = useRef(p);
  useEffect(() => {
    latest.current = p;
  });

  const { lang, current, currentSynced, ranked } = p;
  // On the phone it would open other sources' files at the service to look inside them, with
  // the viewer waiting: there the subtitles are lined up by the sync instead.
  const locked = p.locked || isDeviceServer(p.serverUrl);
  const ready = Boolean(lang && current && ranked && currentSynced === false && !locked);
  const runKey = ready ? `${lang}|${current!.href}` : null;

  useEffect(() => {
    if (!runKey) return;
    const { lang: wanted, current: cur, kind, imdbId, ep } = latest.current;
    const seen = explored.current.get(wanted!) ?? new Set<string>();
    explored.current.set(wanted!, seen);
    seen.add(cur!.href);

    const ctrl = new AbortController();
    const deadline = setTimeout(() => ctrl.abort(), TOTAL_TIMEOUT_MS);
    const type = stremioType(kind);
    const id = videoId(imdbId, ep ?? undefined);
    const subUrls = subtitleAddonUrls(addons, type, id);

    const run = async (): Promise<boolean> => {
      const { ranked: all, tried, titleSubs, serverUrl, serverAvailable } = latest.current;
      const others = (all ?? []).filter(
        (s) => isPlayable(s) && !tried.has(s.href) && !seen.has(s.href),
      );
      if (!others.length) return false;

      // 1. Free checks (no network).
      const free = others.find((s) =>
        sourceHasSynced(wanted!, {
          streamSubs: s.subtitles,
          subs: titleSubs,
          video: { fileName: s.kind === 'direct' ? directFileName(s) : s.filename },
        }),
      );
      if (free) {
        mark('explorer: switching (subtitles known without asking the server)');
        latest.current.onSwitch(free.href);
        return true;
      }
      if (!serverAvailable) return false;

      // 2–3. Ask the server about the most promising ones: titles that mention the
      // language (flags, "multi-sub") first, then in ranking order.
      const order = [...others].sort(
        (a, b) => Number(streamMentions(b, wanted!)) - Number(streamMentions(a, wanted!)),
      );
      let directs = 0;
      let torrents = 0;
      const queue = order.filter((s) =>
        s.kind === 'direct'
          ? directs++ < MAX_DIRECT
          : Boolean(s.torrent) && torrents++ < MAX_TORRENTS,
      );
      /** Set once one source wins: the other checks are dropped. */
      const found = new AbortController();
      const stop = AbortSignal.any([ctrl.signal, found.signal]);

      const check = async (s: RankedStream) => {
        seen.add(s.href);
        const started = Date.now();
        const signal = AbortSignal.any([stop, AbortSignal.timeout(CHECK_TIMEOUT_MS)]);
        const label = `${s.kind} ${streamLabel(parseStreamInfo(s))}`;
        try {
          let url = s.href;
          let fileName = directFileName(s);
          let media: MediaInfo | null = null;
          if (s.kind === 'torrent') {
            const t = await torrentStreamUrl(serverUrl, s.torrent!, signal, s.filename);
            url = t.url;
            fileName = t.fileName || s.filename || '';
            media = t.media;
          }
          const [probed, hash] = await Promise.all([
            media ? Promise.resolve(media) : probeMedia(serverUrl, url, signal).catch(() => null),
            fileHash(serverUrl, url, signal),
          ]);
          media = probed;
          const subs =
            hash || fileName
              ? await fetchSubtitleList(
                  subUrls,
                  type,
                  id,
                  { hash: hash?.hash, size: hash?.size, filename: fileName },
                  signal,
                ).catch(() => titleSubs)
              : titleSubs;
          const ok = sourceHasSynced(wanted!, {
            embedded: embeddedLangs(media),
            streamSubs: s.subtitles,
            subs,
            video: { fileName, fps: media?.video?.fps },
          });
          if (stop.aborted) return;
          mark(`explorer: ${label}: ${ok ? 'has them' : 'no'} after ${seconds(started)}`);
          if (!ok) return;
          found.abort();
          latest.current.onSwitch(s.href, s.kind === 'torrent' ? url : undefined, fileName);
        } catch {
          if (!stop.aborted) mark(`explorer: ${label}: failed after ${seconds(started)}`);
        }
      };

      await Promise.all(
        Array.from({ length: isModestComputer() ? 2 : AT_ONCE }, async (_, worker) => {
          while (!stop.aborted && queue.length && !(worker && latest.current.onScreen))
            await check(queue.shift()!);
        }),
      );
      return found.signal.aborted;
    };

    let cancelled = false;
    const key = runKey;
    const started = Date.now();
    mark(`explorer: looking for a source with ${wanted} subtitles`);
    void run().then((switched) => {
      if (cancelled) return;
      mark(`explorer: ${switched ? 'switched' : 'nothing found'} after ${seconds(started)}`);
      setResult({ key, state: switched ? 'switched' : 'none' });
      if (!switched) latest.current.onNone?.();
    });
    return () => {
      cancelled = true;
      clearTimeout(deadline);
      ctrl.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per language + source
  }, [runKey]);

  if (!runKey) return 'idle';
  return result?.key === runKey ? result.state : 'exploring';
}
