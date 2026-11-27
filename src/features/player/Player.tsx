import { useQuery, useQueryClient } from '@tanstack/react-query';
import type HlsType from 'hls.js';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  embeddedSubtitleUrl,
  getServerUrl,
  isValidServerUrl,
  needsConversion,
  probeMedia,
  raceTorrents,
  setServerUrl,
  StreamingServerError,
  torrentStats,
  transcodeUrl,
} from '@/features/addons/streamingServer';
import { useProgressWriter } from '@/features/library/hooks';
import {
  episodeLabel,
  formatTime,
  isFinished,
  MIN_RESUME_SECONDS,
  nextEpisode,
} from '@/features/library/progress';
import { useI18n } from '@/i18n/i18n';
import { addFailed, clearFailed, getFailed, setMeasuredBandwidth, setPreferred } from './cache';
import type { PlayRequest } from './context';
import { estimateBandwidth } from './device';
import { Icon, type IconName } from './icons';
import { loadPrefs, savePrefs, SUBTITLE_SIZES, type PlayerPrefs } from './prefs';
import { isPlayable, raceGroup, rankStreams, streamLabel, type RankedStream } from './ranking';
import { SettingsMenu, type MenuPage, type Option } from './SettingsMenu';
import { useAddonSubtitles, useServerAvailable, useStreams } from './streams';
import {
  cueAt,
  fetchSubtitles,
  languageName,
  languageRank,
  normalizeLang,
  type Cue,
} from './subtitles';
import { pickReachable, rankContextFor, titleKeyOf, toTorrentCandidate } from './warmup';

type FailReason = 'media' | 'network' | 'timeout';
type HlsInfo = { audio: Option[]; audioId: string | null; levels: Option[]; levelId: string };
const NO_HLS: HlsInfo = { audio: [], audioId: null, levels: [], levelId: 'auto' };
const isHlsUrl = (src: string) => /\.m3u8(\?|$)/i.test(src);

export function Player({
  request,
  onClose,
  onPlay,
}: {
  request: PlayRequest;
  onClose: () => void;
  onPlay: (r: PlayRequest) => void;
}) {
  const { t, lang } = useI18n();
  const queryClient = useQueryClient();
  const ep = useMemo(
    () =>
      request.kind === 'tv' ? { season: request.season ?? 1, episode: request.episode ?? 1 } : null,
    [request],
  );
  const titleKey = titleKeyOf(request.kind, request.tmdbId);
  const [serverUrl, setServerState] = useState(getServerUrl);

  const streamsQ = useStreams(request.kind, request.imdbId, ep);
  const serverQ = useServerAvailable();
  const subsQ = useAddonSubtitles(request.kind, request.imdbId, ep);
  const writer = useProgressWriter();
  const serverAvailable = serverQ.data === true;

  // ── Choosing the stream ────────────────────────────────────────────────────
  const [rankCtx] = useState(() => rankContextFor(titleKey, request.runtimeMin));
  const [failedBefore, setFailedBefore] = useState(getFailed);
  const ranked = useMemo(
    () =>
      streamsQ.data && !serverQ.isPending
        ? rankStreams(streamsQ.data, { ...rankCtx, serverAvailable, failed: failedBefore })
        : null,
    [streamsQ.data, serverQ.isPending, serverAvailable, rankCtx, failedBefore],
  );

  const [tried, setTried] = useState<ReadonlySet<string>>(new Set());
  const [chosen, setChosen] = useState<string | null>(null);
  const best: RankedStream | null = useMemo(() => {
    if (!ranked) return null;
    const pick = chosen ? ranked.find((s) => s.href === chosen && !tried.has(s.href)) : undefined;
    return pick ?? ranked.find((s) => isPlayable(s) && !tried.has(s.href)) ?? null;
  }, [ranked, chosen, tried]);

  // Direct links: check the best few answer before playing, so a dead or slow server
  // is skipped in a second or two instead of waiting for the start timeout.
  const [probed, setProbed] = useState<ReadonlySet<string>>(new Set());
  const probing = Boolean(best && best.kind === 'direct' && !chosen && !probed.has(best.href));
  const current = probing ? null : best;
  useEffect(() => {
    if (!probing || !best || !ranked) return;
    const ctrl = new AbortController();
    const group = raceGroup(ranked, best, tried);
    void pickReachable(group, ctrl.signal).then(({ pick, dead }) => {
      if (ctrl.signal.aborted) return;
      setProbed((p) => new Set([...p, ...group.map((s) => s.href)]));
      if (dead.length) setTried((t) => new Set([...t, ...dead.filter((h) => h !== pick.href)]));
      if (pick.href !== best.href) setChosen(pick.href);
    });
    return () => ctrl.abort();
  }, [probing, best, ranked, tried]);

  const [torrentUrls, setTorrentUrls] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [transcodes, setTranscodes] = useState<Record<string, string>>({});
  const baseSrc = current
    ? current.kind === 'direct'
      ? current.href
      : torrentUrls[current.href]
    : undefined;

  // Codecs and embedded subtitle tracks, read by the server (seeded by the torrent race).
  const mediaQ = useQuery({
    queryKey: ['media', serverUrl, baseSrc],
    queryFn: ({ signal }) => probeMedia(serverUrl, baseSrc!, signal),
    enabled: serverAvailable && Boolean(baseSrc) && !isHlsUrl(baseSrc ?? ''),
    staleTime: Infinity,
    retry: false,
  });
  // Torrents the browser can't decode go to the converted (HLS) version, even when the
  // codecs only became known after playback had started.
  const autoTranscode =
    current?.kind === 'torrent' && baseSrc && needsConversion(mediaQ.data ?? null, rankCtx)
      ? transcodeUrl(serverUrl, baseSrc)
      : undefined;
  const src = current ? (transcodes[current.href] ?? autoTranscode ?? baseSrc) : undefined;

  // ── Refs shared with media callbacks ───────────────────────────────────────
  const container = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<HlsType | null>(null);
  const started = useRef(false);
  /** Source loaded enough to play (even if autoplay was blocked). */
  const loaded = useRef(false);
  const lastSeek = useRef(0);
  const pendingSeek = useRef(request.startAt ?? 0);
  const pos = useRef({ pos: 0, dur: 0 });
  const stalls = useRef<number[]>([]);
  const hadStall = useRef(false);
  const finished = useRef(false);
  const latest = useRef({ current, baseSrc, src, ranked, tried, chosen });
  useEffect(() => {
    latest.current = { current, baseSrc, src, ranked, tried, chosen };
  });

  const fail = useCallback(
    (href: string, reason: FailReason) => {
      const { current: cur, baseSrc: base, src: playing } = latest.current;
      if (href !== cur?.href) return;
      const el = video.current;
      if (el && el.currentTime > 1) pendingSeek.current = el.currentTime;
      // The browser can't decode it: let the streaming server convert it once.
      if (
        reason === 'media' &&
        serverAvailable &&
        !transcodes[href] &&
        base &&
        !isHlsUrl(base) &&
        playing &&
        !isHlsUrl(playing)
      ) {
        setTranscodes((m) => ({ ...m, [href]: transcodeUrl(serverUrl, base) }));
        return;
      }
      addFailed(href);
      setTried((s) => new Set(s).add(href));
      setChosen(null);
    },
    [serverAvailable, transcodes, serverUrl],
  );
  const failRef = useRef(fail);
  useEffect(() => {
    failRef.current = fail;
  });

  // Torrents: the streaming server opens the best few equally good torrents at once
  // and keeps whichever is ready first with the most peers (the "fastest server").
  // A source picked by hand is opened alone.
  useEffect(() => {
    if (!current || current.kind !== 'torrent' || !current.torrent || torrentUrls[current.href])
      return;
    const ctrl = new AbortController();
    const first = current;
    const { ranked: all, tried: skip, chosen: picked } = latest.current;
    const group =
      picked === first.href || !all
        ? [first]
        : raceGroup(all, first, skip).filter((s) => s.kind === 'torrent' && s.torrent);
    raceTorrents(serverUrl, group.map(toTorrentCandidate), ctrl.signal).then(
      ({ infoHash, url, media }) => {
        if (ctrl.signal.aborted) return;
        const winner = group.find((s) => s.torrent!.infoHash === infoHash) ?? first;
        if (media) queryClient.setQueryData(['media', serverUrl, url], media);
        setTorrentUrls((m) => ({ ...m, [winner.href]: url }));
        if (winner.href !== first.href) setChosen(winner.href);
      },
      (err: unknown) => {
        if (ctrl.signal.aborted) return;
        setNotice(
          t(
            err instanceof StreamingServerError && err.code === 'metadata_timeout'
              ? 'player.torrentNoPeers'
              : 'player.torrentFailed',
          ),
        );
        failRef.current(first.href, 'network');
      },
    );
    return () => ctrl.abort();
  }, [current, torrentUrls, serverUrl, queryClient, t]);

  // Give up on a source that doesn't start in time.
  const currentHref = current?.href ?? null;
  const currentKind = current?.kind;
  useEffect(() => {
    if (!src || !currentHref) return;
    started.current = false;
    loaded.current = false;
    const ms = currentKind === 'torrent' ? 60_000 : isHlsUrl(src) ? 45_000 : 25_000;
    const id = setTimeout(() => !loaded.current && failRef.current(currentHref, 'timeout'), ms);
    return () => clearTimeout(id);
  }, [src, currentHref, currentKind]);

  // Attach the source (hls.js for HLS outside Safari).
  const [hlsInfo, setHlsInfo] = useState<HlsInfo>(NO_HLS);
  useEffect(() => {
    const el = video.current;
    if (!el || !src || !currentHref) return;
    let cancelled = false;
    let hls: HlsType | null = null;
    const href = currentHref;

    if (isHlsUrl(src) && !el.canPlayType('application/vnd.apple.mpegurl')) {
      void import('hls.js').then(({ default: Hls }) => {
        if (cancelled) return;
        if (!Hls.isSupported()) return failRef.current(href, 'media');
        hls = new Hls({
          startPosition: pendingSeek.current || -1,
          // Start fast: fetch the first segment while the playlist is parsed, begin at the
          // quality the connection can take, and keep a modest buffer ahead.
          startFragPrefetch: true,
          abrEwmaDefaultEstimate: estimateBandwidth() * 1_000_000,
          maxBufferLength: 30,
          maxMaxBufferLength: 120,
          backBufferLength: 60,
          enableWorker: true,
        });
        pendingSeek.current = 0;
        hlsRef.current = hls;
        const sync = () => {
          if (!hls) return;
          setHlsInfo({
            audio: hls.audioTracks.map((a, i) => ({
              id: String(i),
              label:
                a.name || (a.lang ? languageName(a.lang, lang) : `${t('player.track')} ${i + 1}`),
            })),
            audioId: String(hls.audioTrack),
            levels:
              hls.levels.length > 1
                ? [
                    { id: 'auto', label: t('player.auto') },
                    ...hls.levels
                      .map((l, i) => ({
                        id: String(i),
                        label: l.height ? `${l.height}p` : `${Math.round(l.bitrate / 1000)} kbps`,
                      }))
                      .reverse(),
                  ]
                : [],
            levelId: hls.autoLevelEnabled ? 'auto' : String(hls.currentLevel),
          });
        };
        hls.on(Hls.Events.MANIFEST_PARSED, sync);
        hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, sync);
        hls.on(Hls.Events.AUDIO_TRACK_SWITCHED, sync);
        hls.on(Hls.Events.LEVEL_SWITCHED, sync);
        hls.on(Hls.Events.ERROR, (_e, d) => {
          if (d.fatal)
            failRef.current(href, d.type === Hls.ErrorTypes.MEDIA_ERROR ? 'media' : 'network');
        });
        hls.loadSource(src);
        hls.attachMedia(el);
      });
    } else {
      el.src = src;
    }
    void el.play().catch(() => {});

    return () => {
      cancelled = true;
      // Switching source (another server, or the converted version): carry on from here.
      if (el.currentTime > 1 && !pendingSeek.current) pendingSeek.current = el.currentTime;
      hls?.destroy();
      hlsRef.current = null;
      setHlsInfo(NO_HLS);
      el.removeAttribute('src');
      el.load();
    };
  }, [src, currentHref, lang, t]);

  // ── Playback state ─────────────────────────────────────────────────────────
  const [prefs, setPrefsState] = useState<PlayerPrefs>(() => loadPrefs(lang));
  const setPrefs = (patch: Partial<PlayerPrefs>) =>
    setPrefsState((p) => {
      const next = { ...p, ...patch };
      savePrefs(next);
      return next;
    });
  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(true);
  const [hasStarted, setHasStarted] = useState(false);
  const [ready, setReady] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [bufferedEnd, setBufferedEnd] = useState(0);
  const [rate, setRate] = useState(1);
  const [fullscreen, setFullscreen] = useState(false);
  const [menu, setMenu] = useState<MenuPage | null>(null);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [countdown, setCountdown] = useState<number | null>(null);

  const next = ep && request.seasons ? nextEpisode(request.seasons, ep) : null;

  // ── Progress ───────────────────────────────────────────────────────────────
  const finish = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    const { tmdbId, kind } = request;
    void writer.markWatched(tmdbId, kind, ep?.season ?? null, ep?.episode ?? null).catch(() => {});
    if (kind === 'tv' && next) {
      void writer
        .save({
          tmdb_id: tmdbId,
          media_type: kind,
          season: next.season,
          episode: next.episode,
          position_seconds: 0,
          duration_seconds: 0,
        })
        .catch(() => {});
    } else {
      void writer.remove(tmdbId, kind).catch(() => {});
    }
  }, [request, ep, next, writer]);

  const saveNow = useCallback(() => {
    const { pos: p, dur } = pos.current;
    if (!dur || finished.current) return;
    if (isFinished(p, dur)) return finish();
    if (p < MIN_RESUME_SECONDS) return;
    void writer
      .save({
        tmdb_id: request.tmdbId,
        media_type: request.kind,
        season: ep?.season ?? null,
        episode: ep?.episode ?? null,
        position_seconds: p,
        duration_seconds: dur,
      })
      .catch(() => {});
  }, [request, ep, writer, finish]);
  const saveRef = useRef(saveNow);
  useEffect(() => {
    saveRef.current = saveNow;
  });

  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => saveRef.current(), 15_000);
    return () => clearInterval(id);
  }, [playing]);

  // Save on close; learn the connection got better after a long smooth session.
  useEffect(
    () => () => {
      saveRef.current();
      if (!hadStall.current && pos.current.pos > 600)
        setMeasuredBandwidth(estimateBandwidth() * 1.25);
    },
    [],
  );

  // ── Fullscreen, keyboard, idle controls ────────────────────────────────────
  useEffect(() => {
    void container.current?.requestFullscreen?.().catch(() => {});
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    };
  }, []);

  const hideTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const poke = useCallback(() => {
    setControlsVisible(true);
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setControlsVisible(false), 3000);
  }, []);
  useEffect(() => () => clearTimeout(hideTimer.current), []);
  const showControls = controlsVisible || !playing || menu !== null;

  const togglePlay = useCallback(() => {
    const el = video.current;
    if (!el) return;
    if (el.paused) void el.play().catch(() => {});
    else el.pause();
  }, []);
  const seekBy = useCallback((d: number) => {
    const el = video.current;
    if (el) el.currentTime = Math.max(0, Math.min(el.duration || Infinity, el.currentTime + d));
  }, []);
  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    else void container.current?.requestFullscreen?.().catch(() => {});
  }, []);
  const close = useCallback(() => onClose(), [onClose]);
  const goNext = useCallback(() => {
    if (!next) return;
    saveRef.current();
    onPlay({ ...request, season: next.season, episode: next.episode, startAt: 0 });
  }, [next, onPlay, request]);

  // ── Subtitles ──────────────────────────────────────────────────────────────
  // Three sources: the stream's own list, subtitle addons (+ OpenSubtitles), and tracks
  // inside the video file (extracted by the server; perfectly in sync with that file).
  const embedded = baseSrc && serverAvailable ? (mediaQ.data?.subtitles ?? []) : [];
  const subtitleOptions: (Option & { forced?: boolean })[] = useMemo(() => {
    type Sub = { url: string; lang: string; label?: string; forced?: boolean; inFile?: boolean };
    const fromFile: Sub[] = baseSrc
      ? embedded.map((e) => ({
          url: embeddedSubtitleUrl(serverUrl, baseSrc, e.index),
          lang: e.lang,
          inFile: true,
          forced: e.forced,
          label: [
            languageName(e.lang, lang),
            e.title && !/^(sub(title)?s?|\w{2,3})$/i.test(e.title) ? e.title : null,
            e.forced ? t('player.forced') : null,
          ]
            .filter(Boolean)
            .join(' · '),
        }))
      : [];
    const all: Sub[] = [...(current?.subtitles ?? []), ...(subsQ.data ?? []), ...fromFile];
    const seen = new Set<string>();
    const unique = all.filter((s) => !seen.has(s.url) && seen.add(s.url));
    // Within a language: tracks from the file first for direct links (they match the
    // video exactly and download fast); for torrents they need the whole file, so last.
    const fileFirst = current?.kind === 'direct';
    const sourceRank = (s: Sub) => (s.inFile === fileFirst ? 0 : 1) + (s.forced ? 2 : 0);
    unique.sort(
      (a, b) =>
        languageRank(a.lang, lang) - languageRank(b.lang, lang) ||
        normalizeLang(a.lang).localeCompare(normalizeLang(b.lang)) ||
        sourceRank(a) - sourceRank(b),
    );
    const counts: Record<string, number> = {};
    return unique.map((s) => {
      if (s.inFile) {
        return {
          id: s.url,
          label: `${s.label} (${t('player.embedded')})`,
          hint: normalizeLang(s.lang),
          forced: s.forced,
        };
      }
      const name = languageName(s.lang, lang);
      counts[name] = (counts[name] ?? 0) + 1;
      return {
        id: s.url,
        label: counts[name] > 1 ? `${name} ${counts[name]}` : name,
        hint: normalizeLang(s.lang),
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `embedded` is derived from mediaQ.data
  }, [current?.subtitles, current?.kind, subsQ.data, mediaQ.data, baseSrc, serverUrl, lang, t]);

  const [subtitleChoice, setSubtitleChoice] = useState<string | null | undefined>(undefined);
  /** Subtitle files that failed to load: the automatic choice moves on to the next one. */
  const [badSubs, setBadSubs] = useState<ReadonlySet<string>>(new Set());
  const autoSubtitle = prefs.subtitleLang
    ? (subtitleOptions.find(
        (o) =>
          !o.forced &&
          !badSubs.has(o.id) &&
          (o.hint === prefs.subtitleLang || o.hint?.startsWith(`${prefs.subtitleLang}-`)),
      )?.id ?? null)
    : null;
  const subtitleId = subtitleChoice === undefined ? autoSubtitle : subtitleChoice;
  const [subtitleDelay, setSubtitleDelay] = useState(0);
  const autoChoice = useRef(true);
  useEffect(() => {
    autoChoice.current = subtitleChoice === undefined;
  });

  const cuesQ = useQuery({
    queryKey: ['subtitle-file', subtitleId],
    queryFn: async ({ signal }) => {
      try {
        return await fetchSubtitles(subtitleId!, serverAvailable ? serverUrl : null, signal);
      } catch (err) {
        if (!signal.aborted && autoChoice.current) setBadSubs((b) => new Set(b).add(subtitleId!));
        throw err;
      }
    },
    enabled: Boolean(subtitleId),
    staleTime: Infinity,
    retry: false,
    // Embedded tracks grow while the server reads the file: fetch again until complete.
    refetchInterval: (q) => (q.state.data && !q.state.data.complete ? 8000 : false),
  });
  const [cueText, setCueText] = useState<string | null>(null);
  useEffect(() => {
    const cues: Cue[] | undefined = subtitleId ? cuesQ.data?.cues : undefined;
    if (!cues?.length) {
      const id = requestAnimationFrame(() => setCueText(null));
      return () => cancelAnimationFrame(id);
    }
    let raf = 0;
    let last: string | null = null;
    const tick = () => {
      const el = video.current;
      const text = el ? (cueAt(cues, el.currentTime - subtitleDelay)?.text ?? null) : null;
      if (text !== last) {
        last = text;
        setCueText(text);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [cuesQ.data, subtitleId, subtitleDelay]);

  const chooseSubtitle = (id: string | null) => {
    setSubtitleChoice(id);
    const opt = subtitleOptions.find((o) => o.id === id);
    setPrefs({ subtitleLang: opt?.hint?.split('-')[0] ?? '' });
  };
  const lastSubtitle = useRef<string | null>(null);
  const toggleSubtitles = useCallback(() => {
    if (subtitleId) {
      lastSubtitle.current = subtitleId;
      setSubtitleChoice(null);
    } else {
      setSubtitleChoice(lastSubtitle.current ?? subtitleOptions[0]?.id ?? null);
    }
  }, [subtitleId, subtitleOptions]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest('input, textarea, select')) return;
      const el = video.current;
      const keys: Record<string, () => void> = {
        ' ': togglePlay,
        k: togglePlay,
        ArrowLeft: () => seekBy(-10),
        ArrowRight: () => seekBy(10),
        j: () => seekBy(-10),
        l: () => seekBy(10),
        ArrowUp: () => el && (el.volume = Math.min(1, el.volume + 0.1)),
        ArrowDown: () => el && (el.volume = Math.max(0, el.volume - 0.1)),
        f: toggleFullscreen,
        m: () => el && (el.muted = !el.muted),
        c: toggleSubtitles,
        n: goNext,
        Escape: () => (menu ? setMenu(null) : !document.fullscreenElement && close()),
      };
      const action = keys[e.key];
      if (!action) return;
      e.preventDefault();
      action();
      poke();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [togglePlay, seekBy, toggleFullscreen, toggleSubtitles, goNext, close, menu, poke]);

  // Next-episode countdown after the end.
  useEffect(() => {
    if (countdown === null) return;
    if (countdown <= 0) {
      goNext();
      return;
    }
    const id = setTimeout(() => setCountdown((c) => (c === null ? null : c - 1)), 1000);
    return () => clearTimeout(id);
  }, [countdown, goNext]);

  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(id);
  }, [notice]);

  // ── Media element events ───────────────────────────────────────────────────
  const onPlaying = () => {
    loaded.current = true;
    setReady(true);
    setBuffering(false);
    setPlaying(true);
    if (started.current || !current) return;
    started.current = true;
    setHasStarted(true);
    setChosen(current.href);
    setPreferred(titleKey, { href: current.href, bingeGroup: current.bingeGroup });
  };

  const onWaiting = () => {
    setBuffering(true);
    if (!started.current || !current || hlsInfo.levels.length > 1) return; // HLS adapts by itself
    if (Date.now() - lastSeek.current < 4000) return; // buffering after a seek is normal
    const now = Date.now();
    stalls.current = [...stalls.current.filter((x) => now - x < 60_000), now];
    if (stalls.current.length < 3) return;
    stalls.current = [];
    hadStall.current = true;
    setMeasuredBandwidth(estimateBandwidth() / 2);
    const lower = ranked?.find(
      (s) =>
        isPlayable(s) &&
        !tried.has(s.href) &&
        s.href !== current.href &&
        s.info.res > 0 &&
        current.info.res > 0 &&
        s.info.res < current.info.res,
    );
    if (lower) {
      pendingSeek.current = video.current?.currentTime ?? 0;
      setChosen(lower.href);
      setNotice(t('player.switchedLower', { q: streamLabel(lower.info) || lower.source }));
    }
  };

  const onLoadedMetadata = () => {
    const el = video.current;
    if (!el) return;
    setDuration(el.duration || 0);
    el.playbackRate = rate;
    el.volume = prefs.volume;
    el.muted = prefs.muted;
    if (pendingSeek.current > 0 && !hlsRef.current) {
      el.currentTime = pendingSeek.current;
      pendingSeek.current = 0;
    }
  };

  const onTimeUpdate = () => {
    const el = video.current;
    if (!el) return;
    setTime(el.currentTime);
    if (el.duration) pos.current = { pos: el.currentTime, dur: el.duration };
  };

  const onProgress = () => {
    const el = video.current;
    if (el?.buffered.length) setBufferedEnd(el.buffered.end(el.buffered.length - 1));
  };

  const onEnded = () => {
    setPlaying(false);
    finish();
    if (next) setCountdown(8);
  };

  const retryAll = () => {
    clearFailed(ranked?.map((s) => s.href) ?? []);
    setFailedBefore(new Set());
    setTried(new Set());
    setTranscodes({});
  };

  // ── Server setup (torrents) ────────────────────────────────────────────────
  const saveServer = (url: string) => {
    setServerUrl(url);
    setServerState(getServerUrl());
    void queryClient.invalidateQueries({ queryKey: ['streaming-server'] });
    setTried(new Set());
  };

  // ── What to show ───────────────────────────────────────────────────────────
  const loadingStreams = streamsQ.isPending || serverQ.isPending || probing;
  const noStreams = !loadingStreams && (streamsQ.isError || (streamsQ.data?.length ?? 0) === 0);
  const onlyTorrentsNoServer =
    !serverAvailable &&
    Boolean(ranked?.length) &&
    Boolean(ranked?.some((s) => s.kind === 'torrent')) &&
    !ranked?.some(isPlayable);
  const exhausted = Boolean(ranked) && !current && !noStreams;

  const status = loadingStreams
    ? t('player.findingSource')
    : current?.kind === 'torrent' && !baseSrc
      ? t('player.connecting')
      : current && transcodes[current.href] && !hasStarted
        ? t('player.converting')
        : !hasStarted && !ready
          ? t('player.starting')
          : null;

  // Peers and speed under the spinner while a torrent connects or buffers.
  const statsHash = current?.kind === 'torrent' ? current.torrent?.infoHash : undefined;
  const statsQ = useQuery({
    queryKey: ['torrent-stats', serverUrl, statsHash],
    queryFn: ({ signal }) => torrentStats(serverUrl, statsHash!, signal),
    enabled: Boolean(statsHash) && Boolean(status || buffering),
    refetchInterval: 2000,
    retry: false,
  });
  const stats = statsHash && (status || buffering) ? statsQ.data : null;
  const statsLine = stats
    ? t('player.torrentStats', {
        peers: stats.peers,
        speed: (stats.downloadSpeed / 1_000_000).toFixed(1),
      })
    : null;

  const subtitle = ep ? episodeLabel(ep) : null;
  const pct = (v: number) => (duration ? `${(v / duration) * 100}%` : '0%');

  return (
    <div
      ref={container}
      role="dialog"
      aria-modal="true"
      aria-label={request.title}
      onMouseMove={poke}
      onTouchStart={poke}
      className={`fixed inset-0 z-[100] bg-black text-white select-none ${showControls ? '' : 'cursor-none'}`}
    >
      {request.backdrop && !hasStarted && (
        <img
          src={request.backdrop}
          alt=""
          className="absolute inset-0 size-full object-cover opacity-30"
        />
      )}

      <video
        ref={video}
        playsInline
        autoPlay
        className="absolute inset-0 size-full bg-transparent object-contain"
        onClick={() => (menu ? setMenu(null) : togglePlay())}
        onDoubleClick={toggleFullscreen}
        onPlaying={onPlaying}
        onPlay={() => setPlaying(true)}
        onPause={() => {
          setPlaying(false);
          saveRef.current();
        }}
        onWaiting={onWaiting}
        onCanPlay={() => {
          loaded.current = true;
          setReady(true);
          setBuffering(false);
        }}
        onSeeking={() => (lastSeek.current = Date.now())}
        onLoadedMetadata={onLoadedMetadata}
        onDurationChange={() => setDuration(video.current?.duration || 0)}
        onTimeUpdate={onTimeUpdate}
        onProgress={onProgress}
        onEnded={onEnded}
        onRateChange={() => setRate(video.current?.playbackRate ?? 1)}
        onVolumeChange={() => {
          const el = video.current;
          if (el) setPrefs({ volume: el.volume, muted: el.muted });
        }}
        onError={() => {
          // Ignore errors from a previous source still unloading.
          const el = video.current;
          if (!el?.error || !src || !currentHref || isHlsUrl(src) || el.getAttribute('src') !== src)
            return;
          fail(currentHref, 'media');
        }}
      />

      {/* Subtitles */}
      {cueText && (
        <div
          className={`pointer-events-none absolute inset-x-0 flex justify-center px-6 text-center transition-[bottom] ${
            showControls ? 'bottom-28 sm:bottom-32' : 'bottom-10 sm:bottom-14'
          }`}
        >
          <p
            className={`max-w-4xl leading-snug font-semibold whitespace-pre-line ${SUBTITLE_SIZES[prefs.subtitleSize]} ${
              prefs.subtitleBackground ? 'rounded-md bg-black/75 px-3 py-1' : ''
            }`}
            style={
              prefs.subtitleBackground
                ? undefined
                : { textShadow: '0 0 4px #000, 0 2px 4px #000, 0 0 2px #000' }
            }
          >
            {cueText}
          </p>
        </div>
      )}

      {/* Centre: status / big play */}
      {(status || (buffering && hasStarted)) &&
        !noStreams &&
        !exhausted &&
        !onlyTorrentsNoServer && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center">
            <div className="flex flex-col items-center gap-4">
              <div className="border-accent size-14 animate-spin rounded-full border-4 border-t-transparent" />
              {status && <p className="text-sm text-white/80">{status}</p>}
              {statsLine && <p className="text-xs text-white/60 tabular-nums">{statsLine}</p>}
            </div>
          </div>
        )}
      {(hasStarted || ready) && !playing && !buffering && menu === null && countdown === null && (
        <button
          type="button"
          onClick={togglePlay}
          aria-label={t('player.play')}
          className="absolute top-1/2 left-1/2 grid size-20 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-black/50 backdrop-blur hover:bg-black/70"
        >
          <Icon name="play" className="size-10" />
        </button>
      )}

      {/* Problems */}
      {(noStreams || exhausted || onlyTorrentsNoServer) && (
        <div className="absolute inset-0 grid place-items-center overflow-y-auto p-6">
          <div className="flex w-full max-w-md flex-col gap-4 rounded-2xl bg-neutral-900/90 p-6 ring-1 ring-white/10">
            {onlyTorrentsNoServer ? (
              <ServerForm current={serverUrl} onSave={saveServer} />
            ) : (
              <>
                <p className="text-lg font-semibold">
                  {t(noStreams ? 'player.noStreams' : 'player.allFailed')}
                </p>
                <p className="text-sm text-white/70">
                  {t(noStreams ? 'player.noStreamsHint' : 'player.allFailedHint')}
                </p>
                <div className="flex flex-wrap gap-2">
                  {exhausted && <PillButton onClick={retryAll}>{t('common.retry')}</PillButton>}
                  {exhausted && (
                    <PillButton onClick={() => setMenu('source')}>
                      {t('player.chooseSource')}
                    </PillButton>
                  )}
                  <PillButton onClick={close}>{t('common.close')}</PillButton>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Next episode */}
      {next && (countdown !== null || (duration > 0 && duration - time < 40 && hasStarted)) && (
        <div className="absolute right-4 bottom-28 z-10 flex items-center gap-2 sm:right-8 sm:bottom-32">
          {countdown !== null && (
            <button
              type="button"
              onClick={() => setCountdown(null)}
              className="rounded-lg px-3 py-2 text-sm text-white/80 hover:bg-white/10"
            >
              {t('player.cancel')}
            </button>
          )}
          <button
            type="button"
            onClick={goNext}
            className="flex items-center gap-2 rounded-lg bg-white px-4 py-2.5 font-semibold text-black shadow-xl hover:bg-white/90"
          >
            <Icon name="next" className="size-5" />
            {countdown !== null
              ? t('player.nextIn', { n: countdown })
              : `${t('player.nextEpisode')} · ${episodeLabel(next)}`}
          </button>
        </div>
      )}

      {notice && (
        <div className="absolute top-20 left-1/2 z-20 -translate-x-1/2 rounded-lg bg-neutral-900/90 px-4 py-2 text-sm ring-1 ring-white/10">
          {notice}
        </div>
      )}

      {/* Top bar */}
      <div
        className={`absolute inset-x-0 top-0 flex items-center gap-3 bg-gradient-to-b from-black/80 to-transparent p-4 transition-opacity sm:p-6 ${
          showControls ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      >
        <CtrlButton icon="back" label={t('player.back')} onClick={close} />
        <div className="min-w-0">
          <p className="truncate text-lg font-semibold sm:text-xl">{request.title}</p>
          {subtitle && <p className="text-sm text-white/70">{subtitle}</p>}
        </div>
      </div>

      {/* Bottom controls */}
      <div
        onClick={(e) => e.stopPropagation()}
        className={`absolute inset-x-0 bottom-0 flex flex-col gap-2 bg-gradient-to-t from-black/90 via-black/50 to-transparent px-3 pt-16 pb-3 transition-opacity sm:px-6 sm:pb-5 ${
          showControls ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      >
        <div className="group relative flex h-5 items-center">
          <div className="absolute inset-x-0 h-1 rounded-full bg-white/20 group-hover:h-1.5">
            <div
              className="absolute inset-y-0 left-0 rounded-full bg-white/35"
              style={{ width: pct(bufferedEnd) }}
            />
            <div
              className="bg-accent absolute inset-y-0 left-0 rounded-full"
              style={{ width: pct(time) }}
            />
          </div>
          <input
            type="range"
            min={0}
            max={duration || 0}
            step={1}
            value={Math.min(time, duration || 0)}
            onChange={(e) => {
              const el = video.current;
              if (el) el.currentTime = Number(e.target.value);
              setTime(Number(e.target.value));
            }}
            aria-label={t('player.seek')}
            className="relative h-5 w-full cursor-pointer appearance-none bg-transparent opacity-0 group-hover:opacity-100 [&::-moz-range-thumb]:size-3.5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-white [&::-webkit-slider-thumb]:size-3.5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white"
          />
        </div>

        <div className="flex items-center gap-1 sm:gap-2">
          <CtrlButton
            icon={playing ? 'pause' : 'play'}
            label={t(playing ? 'player.pause' : 'player.play')}
            onClick={togglePlay}
          />
          <CtrlButton icon="back10" label={t('player.back10')} onClick={() => seekBy(-10)} />
          <CtrlButton icon="fwd10" label={t('player.fwd10')} onClick={() => seekBy(10)} />
          <div className="group/vol flex items-center">
            <CtrlButton
              icon={prefs.muted || prefs.volume === 0 ? 'mute' : 'volume'}
              label={t('player.mute')}
              onClick={() => video.current && (video.current.muted = !video.current.muted)}
            />
            {/* Collapsed to zero width with overflow hidden: a bare `w-0` range input
                still paints its thumb, which showed as a dot next to the icon. */}
            <div className="hidden w-0 overflow-hidden transition-[width] group-focus-within/vol:w-24 group-hover/vol:w-24 sm:block">
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={prefs.muted ? 0 : prefs.volume}
                onChange={(e) => {
                  const el = video.current;
                  if (!el) return;
                  el.volume = Number(e.target.value);
                  el.muted = el.volume === 0;
                }}
                aria-label={t('player.volume')}
                className="accent-accent mx-1 block w-22"
              />
            </div>
          </div>
          <span className="ml-1 text-xs text-white/80 tabular-nums sm:text-sm">
            {formatTime(time)} / {formatTime(duration)}
          </span>

          <div className="flex-1" />

          {next && <CtrlButton icon="next" label={t('player.nextEpisode')} onClick={goNext} />}
          <CtrlButton
            icon="cc"
            label={t('player.subtitles')}
            onClick={() => setMenu(menu === 'subtitles' ? null : 'subtitles')}
            active={Boolean(subtitleId)}
          />
          <CtrlButton
            icon="settings"
            label={t('player.settings')}
            onClick={() => setMenu(menu ? null : 'main')}
          />
          {'pictureInPictureEnabled' in document && (
            <CtrlButton
              icon="pip"
              label={t('player.pip')}
              onClick={() =>
                document.pictureInPictureElement
                  ? void document.exitPictureInPicture()
                  : void video.current?.requestPictureInPicture().catch(() => {})
              }
            />
          )}
          <CtrlButton
            icon={fullscreen ? 'exitFullscreen' : 'fullscreen'}
            label={t('player.fullscreen')}
            onClick={toggleFullscreen}
          />
        </div>
      </div>

      {menu && ranked && (
        <SettingsMenu
          page={menu}
          onPage={setMenu}
          subtitles={subtitleOptions}
          subtitleId={subtitleId}
          onSubtitle={chooseSubtitle}
          subtitleSize={prefs.subtitleSize}
          onSubtitleSize={(s) => setPrefs({ subtitleSize: s })}
          subtitleBackground={prefs.subtitleBackground}
          onSubtitleBackground={(v) => setPrefs({ subtitleBackground: v })}
          subtitleDelay={subtitleDelay}
          onSubtitleDelay={setSubtitleDelay}
          audio={hlsInfo.audio}
          audioId={hlsInfo.audioId}
          onAudio={(id) => hlsRef.current && (hlsRef.current.audioTrack = Number(id))}
          qualities={hlsInfo.levels}
          qualityId={hlsInfo.levelId}
          onQuality={(id) => {
            if (!hlsRef.current) return;
            hlsRef.current.currentLevel = id === 'auto' ? -1 : Number(id);
            setHlsInfo((h) => ({ ...h, levelId: id }));
          }}
          rate={rate}
          onRate={(r) => video.current && (video.current.playbackRate = r)}
          sources={ranked}
          currentHref={current?.href ?? null}
          onSource={(href) => {
            pendingSeek.current = video.current?.currentTime ?? pendingSeek.current;
            setTried((s) => {
              const n = new Set(s);
              n.delete(href);
              return n;
            });
            setChosen(href);
            setMenu(null);
          }}
        />
      )}
      {cuesQ.isError && subtitleId && subtitleChoice !== undefined && menu === null && (
        <p className="absolute top-20 right-4 rounded-lg bg-neutral-900/90 px-3 py-2 text-xs">
          {t('player.subtitleFailed')}
        </p>
      )}
    </div>
  );
}

function CtrlButton({
  icon,
  label,
  onClick,
  active,
}: {
  icon: IconName;
  label: string;
  onClick: () => void;
  active?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`grid size-10 shrink-0 place-items-center rounded-full transition-colors hover:bg-white/15 sm:size-11 ${
        active ? 'text-accent' : ''
      }`}
    >
      <Icon name={icon} className="size-6 sm:size-7" />
    </button>
  );
}

function PillButton({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-lg bg-white/10 px-4 py-2 text-sm font-semibold hover:bg-white/20"
    >
      {children}
    </button>
  );
}

function ServerForm({ current, onSave }: { current: string; onSave: (url: string) => void }) {
  const { t } = useI18n();
  const [value, setValue] = useState(current);
  const valid = isValidServerUrl(value);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (valid) onSave(value);
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <p className="text-lg font-semibold">{t('player.noServer.title')}</p>
      <p className="text-sm text-white/70">{t('player.noServer.body')}</p>
      <label className="flex flex-col gap-1 text-sm">
        {t('player.serverUrl')}
        <input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          inputMode="url"
          spellCheck={false}
          className="min-h-11 rounded-lg border border-white/15 bg-black/40 px-3 focus:border-white/40 focus:outline-none"
        />
      </label>
      <button
        type="submit"
        disabled={!valid}
        className="bg-accent text-bg min-h-11 rounded-lg font-semibold disabled:opacity-50"
      >
        {t('player.saveAndRetry')}
      </button>
    </form>
  );
}
