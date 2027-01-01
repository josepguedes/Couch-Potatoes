import { useQuery, useQueryClient } from '@tanstack/react-query';
import type HlsType from 'hls.js';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { LogoLoader } from '@/components/ui/LogoLoader';
import {
  embeddedSubtitleUrl,
  fileHash,
  pictureBars,
  listenAhead,
  watchUrl,
  syncToAudio,
  type AudioSync,
  isEmbeddedSubtitleUrl,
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
import { attachDevice, isDeviceServer, parseDeviceSrc } from './ondevice';
import { CastPanel } from '@/features/cast/CastPanel';
import { atVideoTimes } from '@/features/cast/protocol';
import { tvSources, weightOf } from '@/features/cast/sources';
import { measureSpeed } from '@/features/cast/speed';
import {
  cuesOnTv,
  fitOnTv,
  disconnectTv,
  isConnected,
  openOnTv,
  sayOnTv,
  tvNow,
  useTv,
} from '@/features/cast/tv';
import { TvFilmMenu } from '@/features/cast/TvFilmMenu';
import { useProgressWriter } from '@/features/library/hooks';
import {
  episodeLabel,
  formatTime,
  isFinished,
  MIN_RESUME_SECONDS,
  nextEpisode,
  type EpisodeRef,
} from '@/features/library/progress';
import { useI18n } from '@/i18n/i18n';
import {
  addBanned,
  addBannedSub,
  addFailed,
  clearFailed,
  getBanned,
  getBannedSubs,
  getFailed,
  getGoodSub,
  setGoodSub,
  setMeasuredBandwidth,
  getSync,
  setSync,
  setPreferred,
} from './cache';
import { planFix, shouldTryAnother, type Problem } from './report';
import type { PlayRequest } from './context';
import { isModestComputer, estimateBandwidth } from './device';
import { Icon, type IconName } from './icons';
import {
  loadPrefs,
  savePrefs,
  SUBTITLE_SIZES,
  VIDEO_FIT_CLASS,
  VIDEO_FITS,
  type PlayerPrefs,
} from './prefs';
import {
  audioCandidates,
  dependable,
  fasterAlternative,
  parseStreamInfo,
  fingerprintOf,
  isPlayable,
  looksLikeErrorClip,
  raceGroup,
  rankStreams,
  streamLabel,
  type Candidate,
  type RankedStream,
} from './ranking';
import { pickSubtitleOption } from './subtitlePref';
import { holdSubtitles } from './subtitleHold';
import {
  addMeasured,
  measuredFrom,
  offsetAt,
  stretchOf,
  timingFrom,
  type Measured,
  timedUntil,
} from './localSync';
import {
  audioLangsOf,
  baseLang,
  fileSpeaks,
  otherAudioLangs,
  sourcesSpeaking,
} from './audioSources';
import {
  audioIndexFor,
  loadAudioPick,
  startingAudio,
  saveAudioPick,
  wantedAudioOf,
  type AudioPick,
} from './audioTrack';
import {
  fetchTranslated,
  originalUrl,
  parseTranslated,
  translatedUrl,
  translationsFor,
} from './translate';
import { useHeldSound } from './heldSound';
import { CopyDiagnostics } from './CopyDiagnostics';
import { mark, seconds } from './diagnostics';
import { inDesktopApp, inTvApp } from '@/lib/desktop';
import { onPhone } from '@/lib/phone';
import { useBarZoom } from './barCrop';
import { useLineFree } from './lineFree';
import { PcButton, PcControls, PcLoading } from './PcPlayer';
import { AUDIO_CHECK_SECONDS, PREFLIGHT_MAX_MS, audioVerdict, subtitlesSettled } from './preflight';
import { EpisodesPanel } from './EpisodesPanel';
import { useHoverPanel } from './useHoverPanel';
import { SettingsMenu, type MenuPage, type Option, type Options } from './SettingsMenu';
import {
  fetchStreamsForId,
  mergeSubtitleLists,
  prefetchSubtitles,
  useAddonSubtitles,
  useServerAvailable,
  useStreams,
  videoKeyOf,
} from './streams';
import { sourceKey } from './sourceSearch';
import {
  alignTiming,
  cueAt,
  cueTime,
  embeddedTrackLang,
  fetchSubtitles,
  guessTimingFromDuration,
  NO_TIMING,
  SPEEDS,
  priorityLanguages,
  type SubtitleFile,
  type Timing,
  languageName,
  languageRank,
  normalizeLang,
  pickWorkingSubtitle,
  type Cue,
} from './subtitles';
import { makeAlternatives } from '@/features/addons/videoIds';
import { useEnabledAddons } from '@/features/addons/hooks';
import type { StreamSubtitle } from '@/features/addons/stremio';
import { episodeAired } from '@/features/upcoming/release';
import { useSeason } from '@/lib/tmdb/hooks';
import { alongPlayer, goFullscreen, tapSeek, useMobilePlayer } from './mobile';
import { directFileName, embeddedLangs, useSubtitleExplorer } from './subtitleExplorer';
import { fpsScale, scoreSubtitle, sourceHasSynced, type SubtitleSource } from './subtitleMatch';
import {
  pickReachable,
  preloadSubtitleFiles,
  rankContextFor,
  titleKeyOf,
  toTorrentCandidate,
} from './warmup';

type FailReason = 'media' | 'network' | 'timeout';
type HlsInfo = { audio: Option[]; audioId: string | null; levels: Option[]; levelId: string };
/** Looking for another audio language among the sources: the one being tried, and the way back. */
type AudioHunt = {
  lang: string;
  href: string | null;
  done: string[];
  /** No source to go back to: it is the preferred language, looked for as the title opens. */
  back: { href: string | null; pick: AudioPick | null; at: number };
};
/** Sources opened in search of an audio language before going back. */
const MAX_AUDIO_TRIES = 4;
/** Fewer when nobody asked for it in this title: the viewer is waiting for the film. */
const MAX_PREFERRED_TRIES = 2;
/** Ids of the audio languages that come from another source ("other:pt"). */
const OTHER_AUDIO = 'other:';
const NO_HLS: HlsInfo = { audio: [], audioId: null, levels: [], levelId: 'auto' };
const isHlsUrl = (src: string) => /\.m3u8(\?|$)/i.test(src);

/** How long a torrent gets to open while there are others to try. */
const TORRENT_WAIT_MS = 20_000;
/** A source that hasn't started by now is swapped for a quicker one, when there is one. */
const SLOW_START_MS = 12_000;
/** A converted video only arrives a piece at a time, and a modest PC takes long over the first. */
const CONVERTED_IDLE_MS = 95_000;
/** Swaps made for speed in one play: beyond this the source isn't what is slow. */
const MAX_SPEED_SWAPS = 2;
/** The longest a source that keeps receiving data may take to start. */
const MAX_START_MS = 120_000;
/** On the phone the subtitles may come a moment after the picture. */
const DEVICE_PREFLIGHT_MS = 1_500;
const EXPLORE_WAIT_MS = 8_000;
const SYNC_AFTER_MS = 3_000;
/** The same on a television, whose player keeps a minute or so of film in hand. */
const SYNC_AWAY_MS = 8_000;
/** Times a television may stop to wait before it is given a lighter file. */
const WAITS_TOO_MANY = 3;
/** How many stretches (two minutes each) one measurement is good for there. */
const AWAY_STRETCHES = 5;
/** Bits a second from which a film there isn't read a second time without being asked. */
const AWAY_SYNC_BPS = 30_000_000;
/** Mbit/s from which the audio is read several clips at once. */
const FAST_SYNC_MBPS = 40;
/** Other subtitle files tried when the audio can't confirm the one on screen. */
const SYNC_OTHER_FILES = 2;
/**
 * The longest a subtitle that may be off waits for the audio to measure it, at the start. The
 * quick look answers in 10 to 20 s (from the file's own subtitles, or a minute of audio); a
 * longer wait left the screen without subtitles for too long when it could not tell.
 */
const SYNC_HOLD_MS = 20_000;
/** The same on a television, which starts measuring later and reads the sound over again. */
const SYNC_HOLD_AWAY_MS = 30_000;
/** Lines timed exactly are kept at least this far ahead of the viewer. */
const AHEAD_SEC = 45;
/** Subtitles made for this very file are left as they are unless the audio says otherwise. */
const TRUSTED_SEC = 0.4;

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
  const { data: addons = [] } = useEnabledAddons();
  const ep = useMemo(
    () =>
      request.kind === 'tv' ? { season: request.season ?? 1, episode: request.episode ?? 1 } : null,
    [request],
  );
  const titleKey = titleKeyOf(request.kind, request.tmdbId);
  const [serverUrl, setServerState] = useState(getServerUrl);

  // Pre-flight: a source plays muted behind the loader until its sound and subtitles are
  // checked; one that fails is swapped for the next, and only then does the viewer see it.
  const [verified, setVerified] = useState(false);
  const verifiedRef = useRef(false);
  useEffect(() => {
    verifiedRef.current = verified;
  });
  /** Source that has started playing, and source whose sound has been confirmed. */
  const [startedFor, setStartedFor] = useState<string | null>(null);
  const [audioOkFor, setAudioOkFor] = useState<string | null>(null);
  /** Where to go back to when the viewer is shown the video (and when a source is swapped). */
  const startAtRef = useRef(request.startAt ?? 0);

  // The other ids Stremio may know the video by (see addons/videoIds.ts).
  const alternatives = useMemo(
    () =>
      request.names
        ? makeAlternatives(
            {
              kind: request.kind,
              imdbId: request.imdbId,
              tmdbId: request.tmdbId,
              names: request.names,
              year: request.year ?? null,
            },
            ep,
            lang,
          )
        : undefined,
    // eslint-disable-next-line react-hooks/exhaustive-deps -- by title and episode only
    [request.kind, request.imdbId, request.tmdbId, ep?.season, ep?.episode, lang],
  );
  const streamsQ = useStreams(request.kind, request.imdbId, ep, alternatives);
  const serverQ = useServerAvailable();
  const subsQ = useAddonSubtitles(request.kind, request.imdbId, ep, null, true, alternatives);
  const writer = useProgressWriter();
  const serverAvailable = serverQ.data === true;
  /** No streaming server: this device plays the file itself (no torrents). */
  const deviceMode = isDeviceServer(serverUrl);
  const torrentsAvailable = serverAvailable && !deviceMode;

  // ── On the television (the panel over the player; see features/cast) ──
  const tv = useTv();
  const [casting, setCasting] = useState(() => isConnected(tvNow()));
  /** The film is there: nothing plays here meanwhile. */
  const away = casting && isConnected(tv);

  // ── Choosing the stream ────────────────────────────────────────────────────
  // The film's original audio unless the viewer chose another (kept for its next episodes).
  const [audioPick, setAudioPick] = useState(() => startingAudio(titleKey));
  /** No source has the preferred language: the film's own, unless the file happens to have it. */
  const [noPreferred, setNoPreferred] = useState(false);
  const wantedAudio = noPreferred ? null : wantedAudioOf(audioPick, request.originalLanguage);
  const [audioHunt, setAudioHunt] = useState<AudioHunt | null>(() => {
    const at = request.startAt ?? 0;
    return wantedAudio && !loadAudioPick(titleKey)
      ? { lang: wantedAudio, href: null, done: [], back: { href: null, pick: audioPick, at } }
      : null;
  });
  const [rankCtx] = useState(() => rankContextFor(titleKey, request.runtimeMin));
  // What failed lately, and what the viewer reported as wrong for this title (kept longer).
  const [failedBefore, setFailedBefore] = useState(
    () => new Set([...getFailed(), ...getBanned(titleKey)]),
  );

  // The source is chosen for this viewer: it should come with their subtitle language. The
  // addons' subtitle lists are usually in already (they load while the title page is open);
  // if not, they are waited for a moment, never long, and then the choice is fixed so the
  // video is never swapped under the viewer because a list arrived late.
  const [wantedLangForRank] = useState(() => loadPrefs(lang).subtitleLang || null);
  const [waitedForSubs, setWaitedForSubs] = useState(false);
  const haveStreams = Boolean(streamsQ.data);
  useEffect(() => {
    if (!haveStreams) return;
    const id = setTimeout(() => setWaitedForSubs(true), 1200);
    return () => clearTimeout(id);
  }, [haveStreams]);
  const [rankSubs, setRankSubs] = useState<StreamSubtitle[] | null>(null);
  if (
    haveStreams &&
    rankSubs === null &&
    (!wantedLangForRank || !subsQ.isPending || waitedForSubs)
  ) {
    setRankSubs(subsQ.data ?? []);
  }
  /** The sources in order, for a connection of this speed. */
  const rankAt = useCallback(
    (bandwidthMbps: number) =>
      streamsQ.data && !serverQ.isPending && rankSubs !== null
        ? rankStreams(streamsQ.data, {
            ...rankCtx,
            bandwidthMbps,
            wantedAudio,
            serverAvailable,
            torrentsAvailable,
            failed: failedBefore,
            wantedLang: wantedLangForRank,
            subtitles: rankSubs,
            year: request.kind === 'movie' ? (request.year ?? null) : null,
            names: request.names,
          })
        : null,
    [
      streamsQ.data,
      serverQ.isPending,
      serverAvailable,
      torrentsAvailable,
      rankCtx,
      wantedAudio,
      failedBefore,
      rankSubs,
      wantedLangForRank,
      request.kind,
      request.year,
      request.names,
    ],
  );
  const ranked = useMemo(() => rankAt(rankCtx.bandwidthMbps), [rankAt, rankCtx]);

  const [tried, setTried] = useState<ReadonlySet<string>>(new Set());
  const [chosen, setChosen] = useState<string | null>(null);
  /** Set aside for being slow: not broken, so they come back when nothing else is left. */
  const [slowOnes, setSlowOnes] = useState<ReadonlySet<string>>(new Set());
  const best: RankedStream | null = useMemo(() => {
    if (!ranked) return null;
    const pick = chosen ? ranked.find((s) => s.href === chosen && !tried.has(s.href)) : undefined;
    const left = ranked.filter((s) => isPlayable(s) && !tried.has(s.href));
    return pick ?? left.find((s) => !slowOnes.has(s.href)) ?? left[0] ?? null;
  }, [ranked, chosen, tried, slowOnes]);

  // Direct links: check the best few answer before playing, so a dead or slow server
  // is skipped in a second or two instead of waiting for the start timeout.
  const [probed, setProbed] = useState<ReadonlySet<string>>(new Set());
  const probing = Boolean(best && best.kind === 'direct' && !chosen && !probed.has(best.href));
  const current = probing ? null : best;

  const loadingStreams = streamsQ.isPending || serverQ.isPending || probing;
  const noStreams = !loadingStreams && (streamsQ.isError || (streamsQ.data?.length ?? 0) === 0);
  const onlyTorrentsNoServer =
    !torrentsAvailable &&
    Boolean(ranked?.length) &&
    Boolean(ranked?.some((s) => s.kind === 'torrent')) &&
    !ranked?.some(isPlayable);
  // Not while direct links are still being checked (`current` is empty meanwhile).
  const exhausted = Boolean(ranked) && !current && !probing && !noStreams;
  /** No addon source can be played at all. */
  const noSourceLeft = noStreams || exhausted || onlyTorrentsNoServer;
  useEffect(() => {
    if (exhausted) mark(`no source left: ${tried.size} failed of ${ranked?.length ?? 0}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when it happens
  }, [exhausted]);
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
  /** Name of the video file inside each opened torrent (tells which release it is). */
  const [torrentFiles, setTorrentFiles] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);
  /** Sources the browser failed to decode: played through the server's conversion. */
  const [transcodes, setTranscodes] = useState<ReadonlySet<string>>(new Set());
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
  // Torrents and direct links alike: audio the browser can't decode (AC3 / DTS / TrueHD)
  // would otherwise play silently, with no error to react to.
  // The film's original audio unless the viewer chose another: a file with a dub first is
  // converted so the right track is the one played.
  const audioIdx = audioIndexFor(mediaQ.data, audioPick, request.originalLanguage);
  const convert =
    Boolean(current && baseSrc) &&
    (transcodes.has(current!.href) || needsConversion(mediaQ.data ?? null, rankCtx, audioIdx));
  // Played on this device: always through its own reader, once the file's tracks are known
  // (the browser can't open these files, and the links are often closed to it).
  const onDevicePlay = deviceMode && Boolean(baseSrc) && !isHlsUrl(baseSrc ?? '');
  // A direct link comes by way of the app's own server, which keeps what is read: the subtitle
  // sync then listens to what is already here. Decided once per file: changing it later would
  // start the video again.
  const shared = useMemo(
    () => Boolean(inDesktopApp && serverAvailable && baseSrc && !isHlsUrl(baseSrc)),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per file
    [baseSrc],
  );
  const src =
    !current || away
      ? undefined
      : onDevicePlay && mediaQ.isPending
        ? undefined
        : convert || onDevicePlay
          ? transcodeUrl(serverUrl, baseSrc!, audioIdx)
          : shared && current.kind === 'direct'
            ? watchUrl(serverUrl, baseSrc!)
            : baseSrc;

  // ── Refs shared with media callbacks ───────────────────────────────────────
  const container = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const { soundOff, soundOn, checkSound, isHeld } = useHeldSound(video);
  const hlsRef = useRef<HlsType | null>(null);
  const started = useRef(false);
  /** Source loaded enough to play (even if autoplay was blocked). */
  const loaded = useRef(false);
  /** When the video last received data (see the start timeout). */
  const lastData = useRef(0);
  const lastSeek = useRef(0);
  const pendingSeek = useRef(request.startAt ?? 0);
  const pos = useRef({ pos: 0, dur: 0 });
  const stalls = useRef<number[]>([]);
  const hadStall = useRef(false);
  const finished = useRef(false);
  const hunting = audioHunt !== null;
  const latest = useRef({
    current,
    baseSrc,
    src,
    ranked,
    tried,
    chosen,
    slowOnes,
    hunting,
    wantedAudio,
  });
  useEffect(() => {
    latest.current = {
      current,
      baseSrc,
      src,
      ranked,
      tried,
      chosen,
      slowOnes,
      hunting,
      wantedAudio,
    };
  });

  const fail = useCallback(
    (href: string, reason: FailReason) => {
      const { current: cur, baseSrc: base, src: playing } = latest.current;
      if (href !== cur?.href) return;
      mark(`source failed: ${reason}`);
      const el = video.current;
      if (el && el.currentTime > 1)
        pendingSeek.current = verifiedRef.current ? el.currentTime : startAtRef.current;
      // The browser can't decode it: let the streaming server convert it once.
      if (
        reason === 'media' &&
        serverAvailable &&
        !transcodes.has(href) &&
        base &&
        !isHlsUrl(base) &&
        playing &&
        !isHlsUrl(playing) &&
        !parseDeviceSrc(playing)
      ) {
        setTranscodes((s) => new Set(s).add(href));
        return;
      }
      // Too slow this time isn't broken: it is only remembered when it really failed.
      if (reason !== 'timeout') addFailed(href);
      setTried((s) => new Set(s).add(href));
      setChosen(null);
    },
    [serverAvailable, transcodes],
  );
  const failRef = useRef(fail);
  useEffect(() => {
    failRef.current = fail;
  });

  // For "Copy diagnostics": what was chosen and when.
  const [openedAt] = useState(() => Date.now());
  useEffect(() => mark(`--- play: ${request.title}`), [request.title]);
  const sourceCount = streamsQ.data?.length;
  useEffect(() => {
    if (sourceCount !== undefined) mark(`${sourceCount} sources after ${seconds(openedAt)}`);
  }, [sourceCount, openedAt]);
  useEffect(() => {
    if (current) mark(`source: ${current.kind} ${streamLabel(parseStreamInfo(current))}`);
  }, [current]);
  useEffect(() => {
    const m = mediaQ.data;
    if (m)
      mark(
        `file read: ${m.video?.codec}/${m.audio[0]?.codec}, ${convert ? 'converting' : 'as is'}`,
      );
  }, [mediaQ.data, convert]);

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
    // With another source to fall back on, a torrent nobody answers for isn't waited on for
    // long. One picked by hand, or the only one, gets all the time the server allows.
    const another =
      latest.current.hunting ||
      (picked !== first.href && all?.some((s) => isPlayable(s) && !group.includes(s)));
    const signal = another
      ? AbortSignal.any([ctrl.signal, AbortSignal.timeout(TORRENT_WAIT_MS)])
      : ctrl.signal;
    raceTorrents(serverUrl, group.map(toTorrentCandidate), signal).then(
      ({ infoHash, url, media, fileName }) => {
        if (ctrl.signal.aborted) return;
        const winner = group.find((s) => s.torrent!.infoHash === infoHash) ?? first;
        if (media) queryClient.setQueryData(['media', serverUrl, url], media);
        setTorrentUrls((m) => ({ ...m, [winner.href]: url }));
        if (fileName) setTorrentFiles((m) => ({ ...m, [winner.href]: fileName }));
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

  /** Moves to a quicker source of the same quality; the slow one isn't marked as broken. */
  const speedSwaps = useRef(0);
  const swapForFaster = useCallback((): boolean => {
    const { current: cur, ranked: all, tried: failed, slowOnes: slow } = latest.current;
    const skip = new Set([...failed, ...slow]);
    if (!cur || !all || latest.current.hunting || speedSwaps.current >= MAX_SPEED_SWAPS)
      return false;
    // Never at the cost of the audio the viewer chose.
    const { wantedAudio: audio } = latest.current;
    const next = fasterAlternative(audio ? sourcesSpeaking(all, audio) : all, cur, skip);
    if (!next) return false;
    speedSwaps.current++;
    mark(`source slow: trying ${next.kind} ${streamLabel(next.info)}`);
    const el = video.current;
    if (el && el.currentTime > 1)
      pendingSeek.current = verifiedRef.current ? el.currentTime : startAtRef.current;
    setSlowOnes((s) => new Set(s).add(cur.href));
    setChosen(next.href);
    return true;
  }, []);

  // Give up on a source that doesn't start in time.
  const currentHref = current?.href ?? null;
  const currentKind = current?.kind;
  useEffect(() => {
    if (!src || !currentHref) return;
    started.current = false;
    loaded.current = false;
    // Given up on only when nothing has arrived for a while: a source that is downloading,
    // however slowly, is left to start instead of being swapped again and again.
    const converted = isHlsUrl(src) || parseDeviceSrc(src) !== null;
    const idle = converted ? CONVERTED_IDLE_MS : currentKind === 'torrent' ? 45_000 : 30_000;
    const begun = Date.now();
    lastData.current = begun;
    const id = setInterval(() => {
      if (loaded.current) return clearInterval(id);
      const now = Date.now();
      // Only a link played as it is, that sends nothing: while this computer converts, or a
      // torrent finds its people, another source would only start the wait again.
      const silent = !converted && currentKind === 'direct' && now - lastData.current;
      if (silent && silent >= SLOW_START_MS && swapForFaster()) return clearInterval(id);
      if (now - lastData.current < idle && now - begun < MAX_START_MS) return;
      clearInterval(id);
      failRef.current(currentHref, 'timeout');
    }, 2000);
    return () => clearInterval(id);
  }, [src, currentHref, currentKind, swapForFaster]);

  // Attach the source (hls.js for HLS outside Safari).
  const [hlsInfo, setHlsInfo] = useState<HlsInfo>(NO_HLS);
  const mediaRecoveries = useRef(0);
  useEffect(() => {
    mediaRecoveries.current = 0;
    const el = video.current;
    if (!el || !src || !currentHref) return;
    let cancelled = false;
    let hls: HlsType | null = null;
    const href = currentHref;
    // Swapped for its converted version before being shown: still resume where asked.
    if (!pendingSeek.current && !verifiedRef.current) pendingSeek.current = startAtRef.current;

    // Only Safari plays HLS well by itself. Chromium (and so Electron) now says it can too,
    // but its own HLS player stops at random with a "could not parse" error on these videos.
    const nativeHls =
      Boolean(el.canPlayType('application/vnd.apple.mpegurl')) &&
      /safari/i.test(navigator.userAgent) &&
      !/chrome|chromium|crios|android|edg/i.test(navigator.userAgent);
    const onDevice = parseDeviceSrc(src);
    let stopDevice: (() => void) | null = null;
    if (onDevice) {
      // No streaming server: this device reads the file and turns it into video it can play.
      stopDevice = attachDevice(el, onDevice.url, {
        startAt: pendingSeek.current,
        audio: onDevice.audio,
        onData: () => (lastData.current = Date.now()),
        // Changed or opened again while watching: the phone may not start it by itself.
        onReady: () => {
          if (!cancelled && verifiedRef.current) checkSound();
        },
        onError: (reason) => {
          if (!cancelled) failRef.current(href, reason);
        },
      });
      pendingSeek.current = 0;
    } else if (isHlsUrl(src) && !nativeHls) {
      void import('hls.js').then(({ default: Hls }) => {
        if (cancelled) return;
        if (!Hls.isSupported()) return failRef.current(href, 'media');
        hls = new Hls({
          startPosition: pendingSeek.current || -1,
          // Start fast: fetch the first segment while the playlist is parsed, begin at the
          // quality the connection can take, and keep a modest buffer ahead.
          startFragPrefetch: true,
          abrEwmaDefaultEstimate: estimateBandwidth() * 1_000_000,
          // A good head start, so a source that dips doesn't stop the film.
          ...(isModestComputer()
            ? { maxBufferLength: 40, maxMaxBufferLength: 90, maxBufferSize: 60 * 1000 * 1000 }
            : { maxBufferLength: 90, maxMaxBufferLength: 180, maxBufferSize: 120 * 1000 * 1000 }),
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
        // External HLS with several audio tracks: the film's original language, not a dub.
        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          const want = request.originalLanguage ? normalizeLang(request.originalLanguage) : null;
          const i = want
            ? hls!.audioTracks.findIndex((a) => a.lang && normalizeLang(a.lang) === want)
            : -1;
          if (i > 0) hls!.audioTrack = i;
        });
        hls.on(Hls.Events.MANIFEST_PARSED, sync);
        hls.on(Hls.Events.FRAG_LOADED, () => (lastData.current = Date.now()));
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
      if (el.currentTime > 1 && !pendingSeek.current)
        pendingSeek.current = verifiedRef.current ? el.currentTime : (request.startAt ?? 0);
      stopDevice?.();
      hls?.destroy();
      hlsRef.current = null;
      setHlsInfo(NO_HLS);
      el.removeAttribute('src');
      el.load();
    };
  }, [src, currentHref, lang, t, request.originalLanguage, request.startAt, checkSound]);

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
  /** The episodes, on a computer: open while the pointer is on them, or until closed by a click. */
  const episodes = useHoverPanel();
  const [controlsVisible, setControlsVisible] = useState(true);
  const [countdown, setCountdown] = useState<number | null>(null);

  // Only an episode that has aired is offered as the next one.
  const following = ep && request.seasons ? nextEpisode(request.seasons, ep) : null;
  const followingSeason = useSeason(request.tmdbId, following?.season ?? null);
  const next =
    following &&
    followingSeason.data &&
    episodeAired(followingSeason.data.episodes, following.episode)
      ? following
      : null;
  // Half way through, the next episode's subtitles are fetched, so they are there when it starts.
  const halfway = away
    ? tv.duration > 0 && tv.time > tv.duration * 0.5
    : duration > 0 && time > duration * 0.5;
  useEffect(() => {
    if (!halfway || !next) return;
    void prefetchSubtitles(queryClient, addons, request.kind, request.imdbId, next)
      .then((subs) =>
        preloadSubtitleFiles(queryClient, subs, {
          uiLang: lang,
          preferredLang: loadPrefs(lang).subtitleLang,
          serverUrl: null,
        }),
      )
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per next episode
  }, [halfway, next?.season, next?.episode]);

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

  useEffect(() => {
    if (!away) return;
    const id = setInterval(() => saveRef.current(), 15_000);
    return () => clearInterval(id);
  }, [away]);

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
  const mobile = useMobilePlayer();
  useEffect(() => {
    void goFullscreen(container.current, window.matchMedia?.('(pointer: coarse)').matches);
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
  const showControls = controlsVisible || !playing || menu !== null || episodes.open;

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
    else void goFullscreen(container.current, window.matchMedia?.('(pointer: coarse)').matches);
  }, []);
  // Taps like a phone video app: one shows or hides the controls, two on a side skip 10 s.
  const wasVisible = useRef(false);
  const lastTap = useRef(0);
  const onTouch = () => {
    wasVisible.current = showControls;
    poke();
  };
  const onTap = (e: React.MouseEvent) => {
    if (menu) return setMenu(null);
    if (episodes.open) return episodes.close();
    if (!mobile.touch) return togglePlay();
    const box = container.current?.getBoundingClientRect();
    const side = box ? tapSeek(alongPlayer(e, box, mobile.rotated)) : 0;
    const double = Date.now() - lastTap.current < 300;
    lastTap.current = Date.now();
    if (double && side) return seekBy(side);
    if (wasVisible.current) {
      clearTimeout(hideTimer.current);
      setControlsVisible(false);
    }
  };
  /** Dragging a finger along the seek bar (works turned too, unlike the native slider). */
  const scrub = (e: React.PointerEvent<HTMLElement>) => {
    const el = video.current;
    if (!el || !duration) return;
    const at = alongPlayer(e, e.currentTarget.getBoundingClientRect(), mobile.rotated) * duration;
    el.currentTime = at;
    setTime(at);
    poke();
  };
  const close = useCallback(() => onClose(), [onClose]);
  const goNext = useCallback(() => {
    if (!next) return;
    saveRef.current();
    onPlay({ ...request, season: next.season, episode: next.episode, startAt: 0 });
  }, [next, onPlay, request]);
  const hasEpisodes = !mobile.touch && Boolean(ep && request.seasons?.length);
  const playEpisode = (to: EpisodeRef) => {
    episodes.close();
    if (to.season === ep?.season && to.episode === ep.episode) return;
    saveRef.current();
    onPlay({ ...request, season: to.season, episode: to.episode, startAt: 0 });
  };

  // ── Subtitles ──────────────────────────────────────────────────────────────
  // Three sources: the stream's own list, subtitle addons (+ OpenSubtitles), and tracks
  // inside the video file (extracted by the server; perfectly in sync with that file).
  // The menu shows one entry per language; choosing one checks that language's files
  // in the background and shows the first that works and fits the video. Cues are drawn
  // over the video, so none of this touches playback or the position.
  const embedded = baseSrc && serverAvailable ? (mediaQ.data?.subtitles ?? []) : [];
  // The file playing: its name and frame rate tell which release it is, and its hash
  // lets OpenSubtitles say which subtitles were made for exactly this file.
  const videoFile = useMemo(
    () => ({
      fileName: current
        ? current.kind === 'direct'
          ? directFileName(current)
          : (torrentFiles[current.href] ?? current.filename ?? null)
        : null,
      fps: mediaQ.data?.video?.fps ?? null,
    }),
    [current, torrentFiles, mediaQ.data],
  );
  const hashQ = useQuery({
    queryKey: ['file-hash', serverUrl, baseSrc],
    queryFn: ({ signal }) => fileHash(serverUrl, baseSrc!, signal),
    enabled: serverAvailable && Boolean(baseSrc) && !isHlsUrl(baseSrc ?? ''),
    staleTime: Infinity,
    retry: false,
  });
  const hashDone = !serverAvailable || !baseSrc || isHlsUrl(baseSrc) || !hashQ.isPending;
  const fileMatch = hashDone
    ? hashQ.data || videoFile.fileName
      ? {
          hash: hashQ.data?.hash ?? null,
          size: hashQ.data?.size ?? null,
          filename: videoFile.fileName,
        }
      : null
    : null;
  const matchedQ = useAddonSubtitles(
    request.kind,
    request.imdbId,
    ep,
    fileMatch,
    Boolean(fileMatch),
    alternatives,
  );
  /**
   * Addon subtitles: the matched list (files marked as made for this one) merged with
   * the plain list, so an addon that ignores or rejects the file details keeps its
   * subtitles.
   */
  const addonSubs = useMemo(
    () => mergeSubtitleLists(matchedQ.data, subsQ.data),
    [matchedQ.data, subsQ.data],
  );

  /** Every list has answered: only then is it known that a language has no subtitles. */
  const listsDone =
    !subsQ.isPending &&
    hashDone &&
    !(fileMatch && matchedQ.isPending) &&
    !(serverAvailable && baseSrc && !isHlsUrl(baseSrc) && mediaQ.isPending);
  const subtitleLangs = useMemo(() => {
    type Sub = SubtitleSource;
    const fromFile: Sub[] = baseSrc
      ? embedded.map((e) => ({
          url: embeddedSubtitleUrl(serverUrl, baseSrc, e.index),
          lang: embeddedTrackLang(e, embedded),
          inFile: true,
          forced: e.forced,
        }))
      : [];
    const fromStream: Sub[] = (current?.subtitles ?? []).map((s) => ({ ...s, fromStream: true }));
    const all: Sub[] = [...fromStream, ...(addonSubs ?? []), ...fromFile];
    const seen = new Set<string>();
    const unique = all.filter((s) => !seen.has(s.url) && seen.add(s.url));
    // Within a language, the files most likely in sync with this file first: tracks in
    // the file, hash matches, the stream's own, then the same release. For torrents the
    // file's tracks need the whole file read, so a matching download goes before them.
    // Forced tracks (signs and foreign lines only) are the last resort.
    const meta = new Map<string, { score: number; synced: boolean; fps?: number }>();
    for (const s of unique) {
      const m = scoreSubtitle(s, videoFile);
      const score = s.inFile && current?.kind === 'torrent' ? 89 : m.score;
      meta.set(s.url, { score: score - (s.forced ? 200 : 0), synced: m.synced, fps: s.fps });
    }
    unique.sort(
      (a, b) =>
        languageRank(a.lang, lang) - languageRank(b.lang, lang) ||
        normalizeLang(a.lang).localeCompare(normalizeLang(b.lang)) ||
        meta.get(b.url)!.score - meta.get(a.url)!.score,
    );
    const urls = new Map<string, string[]>();
    for (const s of unique) {
      const code = normalizeLang(s.lang);
      if (code === 'und') continue;
      urls.set(code, [...(urls.get(code) ?? []), s.url]);
    }
    // No Portuguese or no English: translated from a language there is. Put before the files that
    // only have the signs, when that is all there was.
    const madeFrom = new Map<string, string>();
    if (listsDone && current) {
      const files = unique.map((s) => ({ ...s, lang: normalizeLang(s.lang) }));
      const made = translationsFor(files, request.originalLanguage);
      for (const { to, from, url } of made.reverse()) {
        const address = translatedUrl(to, from, url);
        meta.set(address, meta.get(url)!);
        urls.set(to, [address, ...(urls.get(to) ?? [])]);
        madeFrom.set(to, from);
      }
      // The Brazilian files as they are, for when the service that adapts them doesn't answer.
      if (madeFrom.get('pt') === 'pt-BR')
        urls.set('pt', [...urls.get('pt')!, ...(urls.get('pt-BR') ?? [])]);
    }
    const options: Option[] = [...urls.keys()]
      .sort((a, b) => languageRank(a, lang) - languageRank(b, lang))
      .map((code) => ({
        id: code,
        label: languageName(code, lang),
        hint: madeFrom.has(code)
          ? madeFrom.get(code) === 'pt-BR' && code === 'pt'
            ? t('player.subtitleAdapted')
            : t('player.subtitleTranslated', { from: languageName(madeFrom.get(code)!, lang) })
          : undefined,
      }));
    return { options, urls, meta };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `embedded` is derived from mediaQ.data
  }, [
    current?.subtitles,
    current?.kind,
    addonSubs,
    mediaQ.data,
    baseSrc,
    serverUrl,
    lang,
    t,
    videoFile,
    listsDone,
    request.originalLanguage,
  ]);
  const subtitleOptions = subtitleLangs.options;

  /** Chosen language: undefined = automatic (the saved preference), null = off. */
  const [subtitleChoice, setSubtitleChoice] = useState<string | null | undefined>(undefined);
  const autoSubtitle = pickSubtitleOption(subtitleOptions, prefs.subtitleLang, lang);
  const subtitleId = subtitleChoice === undefined ? autoSubtitle : subtitleChoice;
  /** Delay set by hand belongs to the file it was set for: another file starts at zero. */
  const [delayPick, setDelayPick] = useState<{ url: string | null; delay: number }>({
    url: null,
    delay: 0,
  });

  /** Files the viewer skipped with "try another" (out of sync, wrong version…). */
  const [skippedSubs, setSkippedSubs] = useState<ReadonlySet<string>>(() =>
    getBannedSubs(titleKey),
  );
  const subtitleUrls = useMemo(
    () => (subtitleId ? (subtitleLangs.urls.get(subtitleId) ?? []) : []),
    [subtitleId, subtitleLangs],
  );
  const subtitleCandidates = useMemo(
    () => subtitleUrls.filter((u) => !skippedSubs.has(u)),
    [subtitleUrls, skippedSubs],
  );
  // The device has no proxy for subtitle hosts without CORS: the usual ones allow it.
  const subtitleServer = serverAvailable && !deviceMode ? serverUrl : null;
  const subtitleFile = useCallback(
    (url: string) => ({
      queryKey: ['subtitle-file', url],
      queryFn: ({ signal }: { signal: AbortSignal }) => {
        if (!parseTranslated(url)) return fetchSubtitles(url, subtitleServer, signal);
        return fetchTranslated(
          url,
          async (original) => {
            const key = ['subtitle-file', original];
            const have = queryClient.getQueryData<SubtitleFile>(key);
            if (have?.complete) return have;
            const file = await fetchSubtitles(original, subtitleServer, signal);
            queryClient.setQueryData(key, file);
            return file;
          },
          signal,
        );
      },
      staleTime: Infinity,
      retry: false as const,
    }),
    [subtitleServer, queryClient],
  );
  /** The file on screen: kept when the list changes (new addon results, another source). */
  const pickedSub = useRef<string | null>(null);
  // Per file: sources number episodes differently, so the file that worked for one source's
  // "episode 4" may belong to another episode on the next source.
  const fileKey = hashQ.data?.hash ? `:${hashQ.data.hash}` : '';
  const goodKey = subtitleId
    ? `${titleKey}${ep ? `:${ep.season}:${ep.episode}` : ''}:${subtitleId}${fileKey}`
    : null;
  const pickQ = useQuery({
    // Checked again once the length is known, so a file for another cut is swapped out.
    queryKey: [
      'subtitle-pick',
      subtitleId,
      subtitleCandidates,
      duration > 0 ? Math.round(duration / 60) : 0,
    ],
    queryFn: ({ signal }) => {
      // The one on screen, else the one that worked here last time: it is tried first.
      const keep = pickedSub.current ?? (goodKey ? getGoodSub(goodKey) : null);
      const order =
        keep && subtitleCandidates.includes(keep)
          ? [keep, ...subtitleCandidates.filter((u) => u !== keep)]
          : subtitleCandidates;
      return pickWorkingSubtitle(
        order,
        (url) => queryClient.fetchQuery(subtitleFile(url)),
        video.current?.duration || duration,
        signal,
      );
    },
    enabled: Boolean(subtitleId) && subtitleCandidates.length > 0,
    staleTime: Infinity,
    retry: false,
    // None worked: the hosts may only have been busy, so they are tried again.
    refetchInterval: (q) =>
      q.state.status === 'error' && q.state.errorUpdateCount < 4 ? 10_000 : false,
    // Keep showing the current file while a new list is checked.
    placeholderData: (prev, prevQuery) =>
      prevQuery?.queryKey[1] === subtitleId ? prev : undefined,
  });
  const activeSub = subtitleId ? (pickQ.data?.url ?? null) : null;
  const subtitleDelay = delayPick.url === activeSub ? delayPick.delay : 0;
  const setSubtitleDelay = useCallback(
    (delay: number) => setDelayPick({ url: activeSub, delay }),
    [activeSub],
  );
  useEffect(() => {
    if (activeSub) pickedSub.current = activeSub;
  }, [activeSub]);
  // Still on screen after a while: it is a good one, so next time it is tried first.
  useEffect(() => {
    if (!activeSub || !goodKey || isEmbeddedSubtitleUrl(activeSub) || parseTranslated(activeSub))
      return;
    const id = setTimeout(() => setGoodSub(goodKey, activeSub), 20_000);
    return () => clearTimeout(id);
  }, [activeSub, goodKey]);
  const cuesQ = useQuery({
    ...subtitleFile(activeSub ?? ''),
    enabled: Boolean(activeSub),
    // Embedded tracks grow while the server reads the file: fetch again until complete.
    refetchInterval: (q) => {
      if (q.state.status === 'error' && q.state.errorUpdateCount < 4) return 8000;
      return q.state.data && !q.state.data.complete ? 8000 : false;
    },
  });
  // ── Subtitle speed: match the video's frame rate, not just a fixed delay ───
  // Reference: a track inside the video file (any language) is in sync with it by
  // definition; a partial one (still being extracted) is enough to measure the drift.
  const activeInFile = Boolean(activeSub && isEmbeddedSubtitleUrl(activeSub));
  const refUrl = useMemo(() => {
    // Reading a track means reading the whole file. A torrent downloads it anyway; a direct
    // link would be downloaded a second time, competing with the video.
    if (!activeSub || activeInFile || !baseSrc || current?.kind !== 'torrent') return null;
    const tracks = embedded.filter((e) => !e.forced);
    const same = tracks.find((e) => normalizeLang(e.lang) === subtitleId);
    const track = same ?? tracks[0];
    return track ? embeddedSubtitleUrl(serverUrl, baseSrc, track.index) : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `embedded` is derived from mediaQ.data
  }, [activeSub, activeInFile, baseSrc, current?.kind, mediaQ.data, subtitleId, serverUrl]);
  const refQ = useQuery({
    ...subtitleFile(refUrl ?? ''),
    enabled: Boolean(refUrl),
    refetchInterval: (q) =>
      q.state.data && !q.state.data.complete && q.state.data.cues.length < 300 ? 15_000 : false,
  });
  /** Where the film is and whether it plays: here, or on the television. */
  const filmTime = away ? tv.time : time;
  const filmLength = away ? tv.duration : duration;
  const underWay = away ? tv.phase === 'playing' : hasStarted;
  // ── Sync to the dialogue: fit the lines to when people actually speak ────────
  // The server samples a few clips of the film's audio, finds the speech and measures
  // the delay and speed that line the subtitles up with it. Subtitles never wait for it:
  // they show at once and are corrected when the answer arrives.
  const syncCues = cuesQ.data?.complete ? cuesQ.data.cues : null;
  // Only once the subtitle has stayed put for a moment: clicking through languages must not
  // start a heavy audio analysis for each one.
  const [settledSub, setSettledSub] = useState<string | null>(null);
  useEffect(() => {
    const id = setTimeout(() => setSettledSub(activeSub), 1000);
    return () => clearTimeout(id);
  }, [activeSub]);
  // The audio is only analysed when it is needed: a subtitle known to be made for this very
  // file or release (a hash match, the stream's own, the same release) is already in sync, and
  // so is one from inside the video. The viewer can still ask for it with the sync button.
  const knownInSync = Boolean(activeSub && subtitleLangs.meta.get(activeSub)?.synced);
  const canSync =
    serverAvailable &&
    Boolean(baseSrc) &&
    !isHlsUrl(baseSrc ?? '') &&
    Boolean(activeSub) &&
    !activeInFile &&
    (syncCues?.length ?? 0) >= 10;
  // It reads some of the film's audio, so it waits until the video is comfortably playing.
  const [settledPlayback, setSettledPlayback] = useState(false);
  useEffect(() => {
    if (!underWay) return;
    const id = setTimeout(() => setSettledPlayback(true), away ? SYNC_AWAY_MS : SYNC_AFTER_MS);
    return () => clearTimeout(id);
  }, [underWay, away]);
  // The same file (by its hash) keeps its answer, whichever link it comes from.
  // Every audio track of a file goes with the same picture, so what was measured on one holds for
  // the others; and a translated file has the times of the one it is made from.
  const syncKey = `${hashQ.data?.hash ?? baseSrc}|${activeSub && originalUrl(activeSub)}`;
  const timeRef = useRef(0);
  useEffect(() => {
    timeRef.current = filmTime;
  }, [filmTime]);
  // The audio the server has already converted is listened to: it costs no download, so it does
  // not slow the video, and it answers in seconds. Clips from further in the film are only the
  // fallback for when it cannot tell (below).
  // A video played as it is has nothing converted to listen to: the server reads the stretch from
  // the file instead, once the video is playing (so the start of playback has the line to itself).
  // The sync button measures for itself, with the line to itself: what was being measured on its
  // own stops, or both would download the same audio and take several times as long. Once it was
  // pressed for a file, only the stretches further on are still measured without asking.
  const [syncBusy, setSyncBusy] = useState(false);
  /** Whether the video has been shown (its checks are over). */
  const revealed = useRef(false);
  const [syncAskedFor, setSyncAskedFor] = useState<string | null>(null);
  const syncAsked = syncBusy || syncAskedFor === `${baseSrc}|${activeSub}`;
  /** The other files in the language, with their lines (at most `max`). */
  /** Not the times of the one on screen again, nor of one before it (a file and its translation). */
  const otherTimes = (url: string, i: number, all: string[]) =>
    originalUrl(url) !== (activeSub && originalUrl(activeSub)) &&
    all.findIndex((u) => originalUrl(u) === originalUrl(url)) === i;
  const otherFiles = async (
    max: number,
    /** Longest to wait: what has not arrived by then is left out. */
    waitMs?: number,
  ): Promise<{ url: string; cues: Cue[] }[]> => {
    const urls = subtitleUrls
      .filter((u) => u !== activeSub && !skippedSubs.has(u) && !isEmbeddedSubtitleUrl(u))
      .filter(otherTimes)
      .slice(0, max);
    const files: ({ url: string; cues: Cue[] } | undefined)[] = [];
    const all = Promise.all(
      urls.map((u, i) =>
        queryClient
          .fetchQuery(subtitleFile(originalUrl(u)))
          .then((f) => {
            if (f.complete && f.cues.length >= 10) files[i] = { url: u, cues: f.cues };
          })
          .catch(() => {}),
      ),
    );
    await (waitMs ? Promise.race([all, new Promise((r) => setTimeout(r, waitMs))]) : all);
    return files.filter((o) => o !== undefined);
  };
  /** Another file fits the audio: it takes the place of the one on screen, already in sync. */
  const takeFittingFile = (url: string, fit: AudioSync) => {
    queryClient.setQueryData(['subtitle-sync-quick', serverUrl, baseSrc, url, convert], {
      ...fit,
      alternative: undefined,
    });
    pickedSub.current = url;
    setSkippedSubs((prev) => new Set(prev).add(activeSub!));
  };
  /** What was measured, unless the file is made for this video and it only confirms that. */
  const unlessTrusted = useCallback(
    (r: AudioSync | null): AudioSync | null =>
      r && knownInSync && !r.parts && Math.abs(r.offset) < TRUSTED_SEC
        ? { ...r, offset: 0, lines: undefined }
        : r,
    [knownInSync],
  );
  /** Where the quick look listened (the other files are fitted to that same audio). */
  const quickAt = useRef<number | undefined>(undefined);
  const [quickStretch, setQuickStretch] = useState<number | null>(null);
  // Played as it is, the sync reads the same file from the same place as the video: only once the
  // video has plenty in hand. A converted one is listened to on this computer, at no cost.
  const direct = serverAvailable && !deviceMode && !convert && !isHlsUrl(baseSrc ?? '');
  const lineFree = useLineFree(video, direct ? (baseSrc ?? null) : null, serverUrl, shared);
  // A television fills up first: what is listened to is read besides the film.
  // A very heavy film has the line of the television to itself: there it is only done when asked.
  const heavy = filmLength > 0 && ((hashQ.data?.size ?? 0) * 8) / filmLength > AWAY_SYNC_BPS;
  const roomToSync = away ? settledPlayback : !direct || lineFree;
  // Heard from the moment the file is known, while its subtitles are still being chosen.
  const hearFirst =
    shared && direct && Boolean(baseSrc) && !mediaQ.isPending && prefs.subtitleLang !== '';
  useEffect(() => {
    if (!hearFirst) return;
    const ctrl = new AbortController();
    void listenAhead(serverUrl, baseSrc!, audioIdx, startAtRef.current, ctrl.signal);
    return () => ctrl.abort();
  }, [hearFirst, serverUrl, baseSrc, audioIdx]);
  const quickQ = useQuery({
    queryKey: ['subtitle-sync-quick', serverUrl, baseSrc, activeSub, convert],
    queryFn: async ({ signal }) => {
      const saved = getSync<AudioSync>(syncKey);
      if (saved) return saved;
      // Before the video is shown it is measured where it will start.
      const at = away
        ? timeRef.current
        : convert
          ? undefined
          : revealed.current
            ? timeRef.current
            : Math.max(timeRef.current, startAtRef.current);
      quickAt.current = at;
      setQuickStretch(at === undefined ? null : stretchOf(at));
      // The other files in the language go along: when this one fits nowhere (often it is for
      // another episode, as sources number them differently) the one that fits takes its place.
      const others = knownInSync ? [] : await otherFiles(4);
      const result = await syncToAudio(
        serverUrl,
        baseSrc!,
        syncCues!,
        signal,
        audioIdx,
        false,
        false,
        true,
        at,
        undefined,
        !convert,
        others.map((o) => o.cues),
        away,
      );
      const better = result?.alternative !== undefined ? others[result.alternative] : undefined;
      if (result && better) {
        mark('subtitle sync (quick): the file on screen fits nowhere, another one fits the audio');
        takeFittingFile(better.url, result);
        return null;
      }
      mark(`subtitle sync (quick): ${result ? 'answered' : 'no answer'}`);
      return unlessTrusted(result);
    },
    // As early as it can without slowing the video, or at once when the answer is already known.
    enabled:
      canSync &&
      !syncAsked &&
      activeSub === settledSub &&
      (roomToSync || getSync<AudioSync>(syncKey) !== null),
    staleTime: Infinity,
    gcTime: Infinity,
    retry: false,
    // Another audio track may need converting: the lines stay in sync while it is measured again.
    placeholderData: (prev, prevQuery) =>
      prevQuery?.queryKey[2] === baseSrc && prevQuery?.queryKey[3] === activeSub ? prev : undefined,
  });
  // Many films carry their black bars inside the picture: filling the screen means cutting them.
  // It reads other places of the file, so the first look at the subtitles goes before it. A file that is already wide has
  // no room for bars.
  const shape = mediaQ.data?.video;
  const barsQ = useQuery({
    queryKey: ['picture-bars', serverUrl, baseSrc],
    queryFn: ({ signal }) =>
      pictureBars(serverUrl, baseSrc!, video.current?.currentTime ?? 0, signal),
    enabled:
      serverAvailable &&
      !deviceMode &&
      prefs.videoFit !== 'fit' &&
      hasStarted &&
      (!canSync || syncAsked || quickQ.isFetched) &&
      !mediaQ.isPending &&
      (!shape || shape.width / shape.height < 2) &&
      Boolean(baseSrc) &&
      !isHlsUrl(baseSrc ?? ''),
    staleTime: Infinity,
    retry: false,
    // Too dark to tell so far: look again further on.
    refetchInterval: (q) => (q.state.status === 'success' && !q.state.data ? 60_000 : false),
  });
  const barZoom = useBarZoom(video, prefs.videoFit, barsQ.data);
  // Only when that could not tell does the film itself get read, clip by clip.
  const autoSync =
    canSync &&
    activeSub === settledSub &&
    !knownInSync &&
    !syncAsked &&
    settledPlayback &&
    roomToSync &&
    quickQ.isFetched &&
    !quickQ.data;
  const syncQ = useQuery({
    queryKey: ['subtitle-sync', serverUrl, baseSrc, activeSub],
    queryFn: async ({ signal }) => {
      const saved = getSync<AudioSync>(syncKey);
      if (saved) return saved;
      const started = Date.now();
      const result = await syncToAudio(
        serverUrl,
        baseSrc!,
        syncCues!,
        signal,
        audioIdx,
        false,
        estimateBandwidth() >= FAST_SYNC_MBPS,
      );
      mark(`subtitle sync: ${result ? 'answered' : 'no answer'} after ${seconds(started)}`);
      if (result && result.confidence >= 0.5) setSync(syncKey, result);
      return result;
    },
    enabled: autoSync,
    staleTime: Infinity,
    gcTime: Infinity,
    retry: false,
  });
  /** Measured on the audio and agreed on by most clips: trusted over every guess. */
  const syncData = canSync ? (syncQ.data ?? quickQ.data) : null;
  const firstTiming: Timing | null = useMemo(
    () =>
      syncData && syncData.confidence >= 0.5
        ? {
            scale: syncData.scale,
            offset: Math.abs(syncData.offset) < 0.05 ? 0 : syncData.offset,
            parts: syncData.parts,
          }
        : null,
    [syncData],
  );
  // The delay is measured again wherever the viewer goes: a subtitle made for another cut is
  // right at the start and seconds off after the break, or after skipping ahead.
  const [measured, setMeasured] = useState<{ key: string; list: Measured[] }>({
    key: '',
    list: [],
  });
  const measuredList = useMemo(
    () => (measured.key === syncKey ? measured.list : []),
    [measured, syncKey],
  );
  // Lines timed exactly from a subtitle track inside the file: a downloaded file is often a
  // second off from one line to the next, which one delay cannot put right (lines leaving while
  // the person still speaks, or the next one coming early). Video times, by the line's own start.
  const [exact, setExact] = useState<{ key: string; lines: Map<number, [number, number]> }>({
    key: '',
    lines: new Map(),
  });
  const addExact = useCallback(
    (r: AudioSync | null | undefined) => {
      if (!r?.lines?.length) return;
      setExact((prev) => {
        const lines = new Map(prev.key === syncKey ? prev.lines : []);
        for (const [from, start, end] of r.lines!) lines.set(Math.round(from * 100), [start, end]);
        return { key: syncKey, lines };
      });
    },
    [syncKey],
  );
  /** Those of the first answer, then those measured since (newer win). */
  const exactLines = useMemo(() => {
    const lines = new Map<number, [number, number]>();
    for (const [from, start, end] of quickQ.data?.lines ?? [])
      lines.set(Math.round(from * 100), [start, end]);
    if (exact.key === syncKey) for (const [k, v] of exact.lines) lines.set(k, v);
    return lines;
  }, [quickQ.data, exact, syncKey]);
  const stretch = stretchOf(filmTime);
  const askedStretches = useRef(new Set<string>());
  // Also before (or without) a first answer: each stretch can be measured on its own.
  // Not while the button is measuring, nor while the first look is already reading this place from
  // the file: a second read of the same audio only makes both slower.
  const quickReadsHere = quickQ.isFetching && quickStretch === stretch;
  const tracking =
    canSync && underWay && roomToSync && !syncBusy && !quickReadsHere && !(away && heavy);
  useEffect(() => {
    if (!tracking || !baseSrc || !syncCues) return;
    // On a television each look reads that part of the film twice: only now and then.
    const near = away ? AWAY_STRETCHES : 1;
    if (measuredList.some((m) => Math.abs(m.stretch - stretch) < near)) return;
    if (away && quickStretch !== null && Math.abs(quickStretch - stretch) < near && firstTiming)
      return;
    const asked = `${syncKey}|${Math.floor(stretch / near)}`;
    if (askedStretches.current.has(asked)) return;
    const ctrl = new AbortController();
    // Once the viewer has stayed in this stretch for a moment (not while skipping through).
    const id = setTimeout(() => {
      askedStretches.current.add(asked);
      const at = timeRef.current;
      // The delay in use just before this stretch: if it differs here, the server finds the cut.
      const known = timingFrom(firstTiming, measuredList);
      const prior = known ? offsetAt(known, Math.max(0, at - 50)) : undefined;
      syncToAudio(
        serverUrl,
        baseSrc,
        syncCues,
        ctrl.signal,
        audioIdx,
        false,
        false,
        true,
        at,
        prior,
        !convert,
        [],
        away,
      )
        .then((answer) => {
          const r = unlessTrusted(answer);
          if (!r || r.confidence < 0.5) return;
          addExact(r);
          const points = measuredFrom(r, at);
          mark(
            `subtitle sync (at ${Math.round(at)} s): ${points.map((p) => `${p.offset.toFixed(1)} s from ${Math.round(p.from)} s`).join(', ')}`,
          );
          setMeasured((prev) => ({
            key: syncKey,
            list: addMeasured(prev.key === syncKey ? prev.list : [], points),
          }));
        })
        .catch(() => {
          // Left before it answered: try this stretch again when the viewer comes back.
          if (ctrl.signal.aborted) askedStretches.current.delete(asked);
        });
    }, 700);
    return () => {
      clearTimeout(id);
      ctrl.abort();
    };
  }, [
    tracking,
    stretch,
    syncKey,
    measuredList,
    firstTiming,
    serverUrl,
    baseSrc,
    syncCues,
    audioIdx,
    convert,
    addExact,
    unlessTrusted,
    away,
    quickStretch,
  ]);
  const audioTiming: Timing | null = useMemo(
    () => timingFrom(firstTiming, measuredList),
    [firstTiming, measuredList],
  );
  // Lines timed exactly run out a while after where the viewer is: the next ones are asked for
  // before that, so a downloaded file that drifts along the episode stays right all the way.
  const aheadAsked = useRef(0);
  const aheadTick = Math.floor(time / 5);
  useEffect(() => {
    if (
      away ||
      !canSync ||
      !roomToSync ||
      syncBusy ||
      !hasStarted ||
      !baseSrc ||
      !syncCues ||
      !exactLines.size
    )
      return;
    const at = timeRef.current;
    const until = timedUntil(exactLines.values(), at);
    // Nothing timed here: the measuring of this stretch is under way, unless it already ended.
    if (until === null && !measuredList.some((m) => m.stretch === stretchOf(at))) return;
    if ((until !== null && until - at > AHEAD_SEC) || Date.now() - aheadAsked.current < 10_000)
      return;
    aheadAsked.current = Date.now();
    const known = audioTiming;
    void syncToAudio(
      serverUrl,
      baseSrc,
      syncCues,
      AbortSignal.timeout(90_000),
      audioIdx,
      false,
      false,
      true,
      at,
      known ? offsetAt(known, Math.max(0, at - 50)) : undefined,
      !convert,
    )
      .then((r) => {
        if (!r?.lines?.length || r.confidence < 0.5) return;
        addExact(r);
        setMeasured((prev) => ({
          key: syncKey,
          list: addMeasured(prev.key === syncKey ? prev.list : [], measuredFrom(r, at)),
        }));
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps -- looked at every few seconds
  }, [aheadTick, exactLines, canSync, syncBusy, hasStarted, syncKey]);
  // After skipping ahead the lines keep showing with the nearest delay measured (a second off at
  // most after a cut) while the new stretch is measured: hiding them was worse.
  const syncing = autoSync && syncQ.isPending;
  const syncFailed = autoSync && !syncQ.isPending && !audioTiming;
  // A subtitle that may be out of sync is not shown until the audio has measured it (about half a
  // minute): lines that appear before people speak are worse than a short wait. Not for one that
  // is known to fit (made for this file, inside it, or measured before), and never for long.
  const [syncWaitOverFor, setSyncWaitOverFor] = useState<string | null>(null);
  useEffect(() => {
    if (!underWay || !baseSrc) return;
    const wait = away ? SYNC_HOLD_AWAY_MS : SYNC_HOLD_MS;
    const id = setTimeout(() => setSyncWaitOverFor(baseSrc), wait);
    return () => clearTimeout(id);
  }, [underWay, away, baseSrc]);
  const syncWaitOver = syncWaitOverFor === baseSrc;
  // A track inside the file, when the subtitle can be fitted to it, answers at once.
  const refTiming = useMemo(() => {
    const cues = cuesQ.data?.cues;
    const ref = refQ.data?.cues;
    return cues?.length && ref?.length && !activeInFile ? alignTiming(ref, cues) : null;
  }, [cuesQ.data, refQ.data, activeInFile]);
  const holdSubs = holdSubtitles({
    canSync,
    knownInSync,
    audioTiming: Boolean(audioTiming),
    trackTiming: Boolean(refTiming),
    syncFailed,
    syncErrored: syncQ.isError,
    waitOver: syncWaitOver,
  });

  const autoTiming: Timing = useMemo(() => {
    const cues = cuesQ.data?.cues;
    if (!cues?.length || activeInFile) return NO_TIMING;
    if (audioTiming) return audioTiming;
    const info = activeSub ? subtitleLangs.meta.get(activeSub) : undefined;
    const scale = fpsScale(info?.fps, videoFile.fps);
    return (
      // 1. measured against a track inside the file;
      refTiming ??
      // 2. from the frame rates (the subtitle's is known from OpenSubtitles);
      (scale ? { scale, offset: 0 } : null) ??
      // 3. made for this file / release: leave it alone;
      (info?.synced ? NO_TIMING : null) ??
      // 4. runs past the end at film speed: slow it to PAL.
      guessTimingFromDuration(cues, filmLength > 0 ? filmLength : 0) ??
      NO_TIMING
    );
  }, [
    cuesQ.data,
    refTiming,
    activeInFile,
    activeSub,
    subtitleLangs,
    videoFile.fps,
    filmLength,
    audioTiming,
  ]);
  /** 'auto', 'normal' or a SPEEDS id; picked by hand for the file on screen only. */
  const [speedPick, setSpeedPick] = useState<{ url: string | null; speed: string }>({
    url: null,
    speed: 'auto',
  });
  const subtitleSpeed = speedPick.url === activeSub ? speedPick.speed : 'auto';
  const timing: Timing = useMemo(() => {
    if (subtitleSpeed === 'auto') return autoTiming;
    const scale = SPEEDS.find((s) => s.id === subtitleSpeed)?.scale ?? 1;
    return { scale, offset: 0 };
  }, [subtitleSpeed, autoTiming]);
  const speedLabel =
    autoTiming.scale !== 1
      ? (SPEEDS.find((sp) => Math.abs(sp.scale - autoTiming.scale) < 1e-9)?.label ?? null)
      : null;
  /** What "auto" did, shown under it in the menu. */
  const autoSpeedLabel = audioTiming
    ? t('player.subtitleSyncedAudio')
    : syncing
      ? t('player.subtitleSyncing')
      : syncFailed
        ? t('player.subtitleSyncFailed')
        : speedLabel
          ? t('player.subtitleSpeedAdjusted', { what: speedLabel })
          : null;

  // ── Subtitle explorer: no synced subtitles here? Find a source that has them ──
  /** The language wanted even when this source has no file in it at all. */
  const wantedLang =
    subtitleChoice === undefined
      ? prefs.subtitleLang
        ? normalizeLang(prefs.subtitleLang)
        : null
      : subtitleChoice;
  const mediaDone =
    !serverAvailable || !baseSrc || isHlsUrl(baseSrc) || !mediaQ.isPending || mediaQ.isError;
  const currentSynced: boolean | null =
    !wantedLang || !current || !baseSrc
      ? null
      : !mediaDone || !hashDone || subsQ.isPending || (fileMatch !== null && matchedQ.isPending)
        ? null
        : sourceHasSynced(wantedLang, {
            streamSubs: current.subtitles,
            embedded: embeddedLangs(mediaQ.data),
            subs: addonSubs,
            video: videoFile,
          });
  // A file in the language that the sound can line up is as good: leaving a source that already
  // plays for one that has them inside starts everything again, often with a heavier file.
  const linedUpBySound =
    canSync &&
    !deviceMode &&
    !syncFailed &&
    Boolean(
      addonSubs?.some(
        (s) =>
          s.url === (activeSub && originalUrl(activeSub)) &&
          (normalizeLang(s.lang) === wantedLang ||
            normalizeLang(s.lang).startsWith(`${wantedLang}-`)),
      ),
    );
  // Once the film is on screen a translated subtitle will do: no other source is opened for it.
  const translatedHere = verified && Boolean(activeSub && parseTranslated(activeSub));
  const subsHere =
    currentSynced === false && (linedUpBySound || translatedHere) ? true : currentSynced;
  const explorer = useSubtitleExplorer({
    lang: wantedLang,
    kind: request.kind,
    imdbId: request.imdbId,
    ep,
    current,
    currentSynced: subsHere,
    ranked,
    tried,
    serverUrl,
    serverAvailable,
    titleSubs: subsQ.data,
    // Switching subtitles by hand must never swap the video under the viewer.
    // Nor may a search for subtitles lose the audio the viewer chose.
    locked: subtitleChoice !== undefined || wantedAudio !== null || hunting || casting,
    onScreen: verified,
    onSwitch: (href, url, fileName) => {
      // Carry on from the same moment on the new source.
      const el = video.current;
      if (el && el.currentTime > 1)
        pendingSeek.current = verifiedRef.current ? el.currentTime : startAtRef.current;
      if (url) setTorrentUrls((m) => ({ ...m, [href]: url }));
      if (url && fileName) setTorrentFiles((m) => ({ ...m, [href]: fileName }));
      setChosen(href);
    },
  });
  const [cueText, setCueText] = useState<string | null>(null);
  const subtitleStatus: 'checking' | 'extracting' | 'failed' | null = !subtitleId
    ? null
    : pickQ.isError || (subtitleCandidates.length === 0 && subtitleUrls.length === 0)
      ? 'failed'
      : !activeSub
        ? 'checking'
        : isEmbeddedSubtitleUrl(activeSub) && (!cuesQ.data || !cuesQ.data.complete) && !cueText
          ? 'extracting'
          : null;

  // The lines timed exactly (from a track inside the file) at their own times: put in the
  // subtitle's clock with the timing in use, so the delay set by hand still moves them too.
  const shownCues = useMemo(() => {
    const cues = cuesQ.data?.cues;
    if (!cues?.length || !exactLines.size) return cues;
    return cues
      .map((c) => {
        const at = exactLines.get(Math.round(c.start * 100));
        return at ? { ...c, start: cueTime(at[0], timing), end: cueTime(at[1], timing) } : c;
      })
      .sort((a, b) => a.start - b.start);
  }, [cuesQ.data, exactLines, timing]);
  useEffect(() => {
    // Shown at once with the best timing known; the audio sync refines it when it lands.
    const cues: Cue[] | undefined = activeSub ? shownCues : undefined;
    if (!cues?.length) {
      const id = requestAnimationFrame(() => setCueText(null));
      return () => cancelAnimationFrame(id);
    }
    let raf = 0;
    let last: string | null = null;
    const tick = () => {
      const at = video.current?.currentTime ?? null;
      const text =
        at === null || holdSubs
          ? null
          : (cueAt(cues, cueTime(at, timing, subtitleDelay))?.text ?? null);
      if (text !== last) {
        last = text;
        setCueText(text);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [shownCues, activeSub, subtitleDelay, timing, holdSubs]);

  // ── What the television gets ───────────────────────────────────────────────
  /** What it was last asked to play: another source or audio picked here is sent again. */
  const sentToTv = useRef<string | null>(null);
  const tvKey = current?.kind === 'direct' ? `${current.href} ${audioIdx}` : 'other';
  // Before the first film the line is measured: the television is given what it can keep up with.
  const [lineKnownFor, setLineKnownFor] = useState<string | null>(null);
  const sample = away && current?.kind === 'direct' ? current.href : null;
  useEffect(() => {
    if (!sample) return;
    let left = false;
    void measureSpeed(sample).finally(() => !left && setLineKnownFor(sample));
    return () => {
      left = true;
    };
  }, [sample]);
  const tvReady =
    away &&
    Boolean(ranked) &&
    !loadingStreams &&
    (current?.kind !== 'direct' || mediaDone) &&
    // Once something was sent, changing the source there waits for nothing.
    (!sample || lineKnownFor !== null);
  /** It could not open the source chosen here and went on to this one: the same is used here. */
  const adopted = useRef<string | null>(null);
  // Not always known: without it, how much a file asks of the line couldn't be told at all.
  const lengthMin = request.runtimeMin || (ep ? 45 : 110);
  const autoChosenFor = useRef<string | null>(null);
  const hrefThere = away && tv.phase === 'playing' ? tv.href : null;
  useEffect(() => {
    if (!hrefThere || !sentToTv.current || hrefThere === currentHref) return;
    adopted.current = hrefThere;
    const id = setTimeout(() => setChosen(hrefThere), 0);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- when it changes there, not here
  }, [hrefThere]);
  useEffect(() => {
    if (!away) {
      sentToTv.current = null;
      autoChosenFor.current = null;
    }
    if (!tvReady || !ranked || sentToTv.current === tvKey) return;
    if (currentHref && adopted.current === currentHref) {
      adopted.current = null;
      // Playing already, with the file's first audio: sent again only for another one.
      if (audioIdx <= 0) {
        sentToTv.current = tvKey;
        return;
      }
    }
    const here = verifiedRef.current ? pos.current.pos : startAtRef.current;
    const at = sentToTv.current === null ? here : tvNow().time;
    sentToTv.current = tvKey;
    const mbps = estimateBandwidth();
    // The first time a film goes to the television's own app, the source is chosen for it by
    // the speed just measured. After that, what the viewer picks is what is sent.
    const film = ep ? `${titleKey} ${episodeLabel(ep)}` : titleKey;
    const choose = inTvApp && autoChosenFor.current !== film;
    autoChosenFor.current = film;
    const sources = tvSources(
      (choose && rankAt(mbps)) || ranked,
      choose ? null : currentHref,
      getBanned(titleKey),
      { mbps, runtimeMin: lengthMin },
    );
    openOnTv({
      title: request.title,
      sub: ep ? episodeLabel(ep) : '',
      sources,
      at,
      // The track chosen belongs to the file playing here, not to a lighter one sent instead.
      audio: currentHref && mediaQ.data && sources[0] === currentHref ? audioIdx : -1,
      runtimeMin: request.runtimeMin,
    });
  }, [
    away,
    tvReady,
    tvKey,
    ranked,
    rankAt,
    currentHref,
    audioIdx,
    mediaQ.data,
    request,
    ep,
    titleKey,
    lengthMin,
  ]);
  useEffect(() => {
    if (!away) return;
    // The timing may be refined several times in a row.
    const id = setTimeout(() => {
      const lines = activeSub && !holdSubs ? shownCues : undefined;
      cuesOnTv(lines ? atVideoTimes(lines, timing, subtitleDelay) : [], {
        size: prefs.subtitleSize,
        box: prefs.subtitleBackground,
      });
    }, 300);
    return () => clearTimeout(id);
  }, [
    away,
    activeSub,
    shownCues,
    timing,
    subtitleDelay,
    holdSubs,
    prefs.subtitleSize,
    prefs.subtitleBackground,
  ]);
  // On a television it is said what is going on, or the lines would seem to be missing.
  const measuringThere = away && underWay && canSync && quickQ.isFetching;
  const inTime = Boolean(audioTiming);
  const saidFor = useRef<string | null>(null);
  useEffect(() => {
    if (measuringThere && !inTime && saidFor.current !== syncKey) {
      saidFor.current = syncKey;
      const id = setTimeout(() => setNotice(t('player.syncing')), 0);
      return () => clearTimeout(id);
    }
  }, [measuringThere, inTime, syncKey, t]);
  const toldFor = useRef<string | null>(null);
  useEffect(() => {
    if (!away || !inTime || saidFor.current !== syncKey || toldFor.current === syncKey) return;
    toldFor.current = syncKey;
    const id = setTimeout(() => setNotice(t('player.syncDone')), 0);
    return () => clearTimeout(id);
  }, [away, inTime, syncKey, t]);
  // It keeps stopping to wait: the line can't keep up with this file, so a lighter one is sent.
  const struggling = away && tv.phase === 'playing' && tv.waits >= WAITS_TOO_MANY;
  useEffect(() => {
    if (!struggling || !ranked) return;
    const now = ranked.find((s) => s.href === tvNow().href);
    const weight = now ? weightOf(now, lengthMin) : 0;
    if (!now || !weight) return;
    const mbps = weight * 0.7;
    const sources = tvSources(
      ranked.filter((s) => {
        const w = weightOf(s, lengthMin);
        return s.href !== now.href && w > 0 && w < weight * 0.7;
      }),
      null,
      getBanned(titleKey),
      { mbps, runtimeMin: lengthMin },
    );
    if (!sources.length) return;
    setMeasuredBandwidth(mbps);
    mark(`television: waiting too often, a lighter source instead`);
    openOnTv({
      title: request.title,
      sub: ep ? episodeLabel(ep) : '',
      sources,
      at: tvNow().time,
      audio: -1,
      runtimeMin: request.runtimeMin,
    });
    // Not undone when the new file starts and the count goes back to nothing.
    setTimeout(() => setNotice(t('cast.lighter')), 0);
  }, [struggling, ranked, request, ep, titleKey, lengthMin, t]);
  // Where it is there is where the viewer is: saved, and gone back to.
  useEffect(() => {
    if (!away || !sentToTv.current || !tv.duration) return;
    pos.current = { pos: tv.time, dur: tv.duration };
  }, [away, tv.time, tv.duration]);
  const endedThere = away && tv.ended;
  useEffect(() => {
    if (!endedThere || !sentToTv.current) return;
    finish();
    // Nothing comes next: the television goes back to its pages.
    const id = setTimeout(() => (next ? setCountdown(8) : close()), 0);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when it ends
  }, [endedThere]);
  // In the app of the television there is no other screen to say it on.
  const failedThere = inTvApp && away && (tv.phase === 'failed' || noStreams);
  useEffect(() => {
    if (!failedThere) return;
    const links = ranked ? tvSources(ranked, currentHref, getBanned(titleKey)) : [];
    sayOnTv(t(ranked?.length && !links.length ? 'cast.onlyTorrents' : 'cast.failed'));
    close();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when it fails
  }, [failedThere]);
  useEffect(() => {
    if (away) fitOnTv(prefs.videoFit === 'stretch' ? 'fill' : prefs.videoFit);
  }, [away, prefs.videoFit]);
  useEffect(() => {
    if (away && notice) sayOnTv(notice);
  }, [away, notice]);
  const openCast = () => {
    video.current?.pause();
    episodes.close();
    setMenu(null);
    setCasting(true);
  };
  const stopCast = () => {
    if (away && sentToTv.current) {
      saveRef.current();
      pendingSeek.current = tv.time;
      startAtRef.current = tv.time;
    }
    const wasAway = away;
    disconnectTv();
    setMenu(null);
    setCountdown(null);
    setCasting(false);
    // Taken away and put back, the video starts by itself; only paused, it doesn't.
    if (!wasAway) void video.current?.play().catch(() => {});
  };

  // Audio tracks: the ones inside the file, or those an HLS source offers itself.
  const fileAudio = baseSrc && !isHlsUrl(baseSrc) ? (mediaQ.data?.audio ?? []) : null;
  const audioOptions: Option[] = fileAudio
    ? fileAudio.map((a, i) => ({
        id: String(i),
        label: a.lang ? languageName(normalizeLang(a.lang), lang) : `${t('player.track')} ${i + 1}`,
        hint: `${a.codec.toUpperCase()} · ${a.channels > 2 ? `${a.channels - 1}.1` : `${a.channels}.0`}`,
      }))
    : hlsInfo.audio;
  // The languages only other sources have.
  const huntedLang = audioHunt?.lang ?? null;
  const fileTracks = mediaQ.data?.audio;
  const otherAudios: Option[] = useMemo(() => {
    const original = request.originalLanguage;
    const here = (fileTracks ?? []).flatMap((a) => (a.lang ? [a.lang] : []));
    const left = (ranked ?? []).filter((s) => isPlayable(s) && !tried.has(s.href));
    return otherAudioLangs(
      left,
      here.length ? here : current ? audioLangsOf(current, original) : [],
      original,
      [...priorityLanguages(lang), original ?? 'en'],
    ).map((l) => {
      // The source it would open: how good it is, and how many people share it.
      const info = audioCandidates(left, l, original)[0]?.info;
      return {
        id: `${OTHER_AUDIO}${l}`,
        label: languageName(l, lang),
        hint:
          huntedLang === l
            ? t('player.audioLooking')
            : [
                t('player.audioOtherSource'),
                info?.res ? (info.res === 2160 ? '4K' : `${info.res}p`) : null,
                info?.cached ? '⚡' : info && info.seeders !== null ? `👤 ${info.seeders}` : null,
              ]
                .filter(Boolean)
                .join(' · '),
      };
    });
  }, [fileTracks, ranked, tried, current, request.originalLanguage, lang, huntedLang, t]);
  /** Offered while a language other than the film's own is playing, or already preferred. */
  const playingLang = fileAudio?.[audioIdx]?.lang ?? wantedAudio;
  const dubLang = wantedAudioOf(
    { lang: playingLang ?? null, index: audioIdx },
    request.originalLanguage,
  );
  const preferLang = hunting ? null : (dubLang ?? (prefs.audioLang || null));
  const chooseAudio = (id: string) => {
    if (!current) return;
    // The order of the sources follows the audio chosen: this one stays until told otherwise.
    setChosen(current.href);
    if (id.startsWith(OTHER_AUDIO)) {
      const wanted = id.slice(OTHER_AUDIO.length);
      if (audioHunt?.lang === wanted) return;
      const el = video.current;
      const at = el && verifiedRef.current ? el.currentTime : startAtRef.current;
      setAudioHunt({
        lang: wanted,
        href: null,
        done: [],
        back: audioHunt?.back.href ? audioHunt.back : { href: current.href, pick: audioPick, at },
      });
      setNoPreferred(false);
      setAudioPick({ lang: wanted, index: -1 });
      setNotice(t('player.audioLookingFor', { lang: languageName(wanted, lang) }));
      return;
    }
    setAudioHunt(null);
    setNoPreferred(false);
    const index = Number(id);
    if (!fileAudio) {
      if (hlsRef.current) hlsRef.current.audioTrack = index;
      return;
    }
    const el = video.current;
    // Carry on from the same moment in the new track.
    if (el && el.currentTime > 1 && index !== audioIdx) pendingSeek.current = el.currentTime;
    const pick = { lang: fileAudio[index]?.lang ?? null, index };
    setAudioPick(pick);
    saveAudioPick(titleKey, pick);
    // Subtitles the other track could not confirm are measured again on this one.
    if (!audioTiming && index !== audioIdx) {
      askedStretches.current.clear();
      otherFilesFor.current = null;
      void queryClient.resetQueries({ queryKey: ['subtitle-sync-quick', serverUrl, baseSrc] });
      void queryClient.resetQueries({ queryKey: ['subtitle-sync', serverUrl, baseSrc] });
    }
  };
  // Going through the sources said to have the audio chosen, until one really has it.
  useEffect(() => {
    if (!audioHunt || !ranked) return;
    const step = () => {
      const { lang: wanted, href, done, back } = audioHunt;
      if (href) {
        const here = current?.href === href;
        const found = tried.has(href)
          ? false
          : here && mediaQ.data
            ? fileSpeaks(mediaQ.data, wanted)
            : // A file nobody can look into: its description is believed once it plays.
              here && !mediaQ.isFetching && (startedFor === href || (away && Boolean(baseSrc)))
              ? true
              : null;
        if (found === null) return;
        mark(`audio ${wanted}: ${found ? 'found' : 'not in this source'}`);
        if (found) {
          saveAudioPick(titleKey, { lang: wanted, index: -1 });
          setAudioHunt(null);
          setNotice(null);
          return;
        }
      }
      const asked = back.href !== null;
      const next =
        done.length < (asked ? MAX_AUDIO_TRIES : MAX_PREFERRED_TRIES)
          ? audioCandidates(ranked, wanted, request.originalLanguage).find(
              (s) =>
                (asked || dependable(s)) &&
                !tried.has(s.href) &&
                !done.includes(s.href) &&
                s.href !== back.href,
            )
          : undefined;
      const to = next ? next.href : back.href;
      if (to && to !== current?.href) pendingSeek.current = back.at;
      if (next) {
        setAudioHunt({ ...audioHunt, href: next.href, done: [...done, next.href] });
        setChosen(next.href);
      } else {
        setAudioHunt(null);
        setAudioPick(back.pick);
        setChosen(back.href);
        if (asked) setNotice(t('player.audioNotFound', { lang: languageName(wanted, lang) }));
        else setNoPreferred(true);
      }
    };
    const id = setTimeout(step);
    return () => clearTimeout(id);
  }, [
    audioHunt,
    ranked,
    current?.href,
    tried,
    mediaQ.data,
    mediaQ.isFetching,
    startedFor,
    away,
    baseSrc,
    titleKey,
    request.originalLanguage,
    lang,
    t,
  ]);

  const chooseSubtitle = (id: string | null) => {
    setSubtitleChoice(id);
    // The exact choice ('pt-BR'), kept for the next episodes.
    setPrefs({ subtitleLang: id ?? '' });
  };
  /** "Out of sync? Try another": skip the file on screen and check the next one. */
  const nextSubtitle = () => {
    if (!activeSub) return;
    pickedSub.current = null;
    const rest = subtitleUrls.filter((u) => u !== activeSub && !skippedSubs.has(u));
    // Went through them all: start over, leaving out only the one on screen.
    setSkippedSubs(rest.length ? new Set(skippedSubs).add(activeSub) : new Set([activeSub]));
  };

  // The audio couldn't confirm this file (often one timed for another cut): try others in the
  // same language, which is quick as the audio is already heard. None fits: the first returns.
  const syncRetry = useRef<{
    of: string;
    first: string;
    skipped: ReadonlySet<string>;
    n: number;
  } | null>(null);
  useEffect(() => {
    if (!syncFailed || !activeSub) return;
    const of = `${subtitleId}|${baseSrc}`;
    if (syncRetry.current?.of !== of)
      syncRetry.current = { of, first: activeSub, skipped: skippedSubs, n: 0 };
    const retry = syncRetry.current;
    const more = subtitleUrls.some((u) => u !== activeSub && !skippedSubs.has(u));
    if (retry.n < SYNC_OTHER_FILES && more) {
      retry.n++;
      mark('subtitle sync: trying another file');
      nextSubtitle();
    } else if (activeSub !== retry.first) {
      retry.n = SYNC_OTHER_FILES;
      pickedSub.current = retry.first;
      setSkippedSubs(retry.skipped);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per file that failed
  }, [syncFailed, activeSub]);

  // The quick look found no delay at all for this file: it may be for another episode (sources
  // number episodes differently, and the file that worked for one source is tried first on the
  // next). The other files in the language are fitted to the same audio, which takes seconds as
  // it has already been read, and the first that fits takes its place, already in sync. A file
  // that fits nowhere fits no other file's audio either: measured, another episode's subtitles
  // never had four windows agree.
  const otherFilesFor = useRef<string | null>(null);
  const quickFound = quickQ.isFetched ? Boolean(quickQ.data) : null;
  useEffect(() => {
    if (syncAsked || quickFound !== false || !canSync || !activeSub || !baseSrc) return;
    const of = `${baseSrc}|${activeSub}`;
    if (otherFilesFor.current === of) return;
    otherFilesFor.current = of;
    const others = subtitleUrls
      .filter((u) => u !== activeSub && !skippedSubs.has(u) && !isEmbeddedSubtitleUrl(u))
      .filter(otherTimes);
    if (!others.length) return;
    const ctrl = new AbortController();
    const at = convert && !away ? undefined : quickAt.current;
    void (async () => {
      for (const url of others) {
        const file = await queryClient.fetchQuery(subtitleFile(originalUrl(url))).catch(() => null);
        if (ctrl.signal.aborted) return;
        if (!file?.complete || file.cues.length < 10) continue;
        const fit = await syncToAudio(
          serverUrl,
          baseSrc,
          file.cues,
          ctrl.signal,
          audioIdx,
          false,
          false,
          true,
          at,
          undefined,
          !convert,
          [],
          away,
        ).catch(() => null);
        if (ctrl.signal.aborted) return;
        if (fit && fit.confidence >= 0.5) {
          mark('subtitle sync: the file on screen fits nowhere, another one fits the audio');
          queryClient.setQueryData(['subtitle-sync-quick', serverUrl, baseSrc, url, convert], fit);
          pickedSub.current = url;
          setSkippedSubs((prev) => new Set(prev).add(activeSub));
          return;
        }
      }
    })();
    return () => ctrl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per file that found nothing
  }, [quickFound, activeSub, baseSrc, syncAsked]);

  /** Line the subtitles up with the film's audio, now (the button next to CC). */
  const syncAvailable =
    Boolean(subtitleId) && serverAvailable && Boolean(baseSrc) && !isHlsUrl(baseSrc ?? '');
  const syncRun = useRef<AbortController | null>(null);
  // Another video, or left the player: nobody waits for that answer any more.
  useEffect(() => () => syncRun.current?.abort(), [baseSrc]);
  const runSync = async (): Promise<boolean> => {
    // A second press waits for the first: starting over would only take longer.
    if (syncRun.current) {
      setNotice(t('player.syncing'));
      return false;
    }
    if (!activeSub || !baseSrc) {
      setNotice(t('player.syncNotReady'));
      return false;
    }
    const ctrl = new AbortController();
    syncRun.current = ctrl;
    const started = Date.now();
    setSyncBusy(true);
    setSyncAskedFor(`${baseSrc}|${activeSub}`);
    setNotice(t('player.syncing'));
    const quickKey = ['subtitle-sync-quick', serverUrl, baseSrc, activeSub, convert];
    const fullKey = ['subtitle-sync', serverUrl, baseSrc, activeSub];
    const good = (r: AudioSync | null): r is AudioSync => Boolean(r && r.confidence >= 0.5);
    /** The app's server may be starting again: one more try after a moment. */
    const ask = async (run: () => Promise<AudioSync | null>): Promise<AudioSync | null> => {
      try {
        return await run();
      } catch {
        if (ctrl.signal.aborted) return null;
        await new Promise((r) => setTimeout(r, 3000));
        return ctrl.signal.aborted ? null : await run().catch(() => null);
      }
    };
    /** Clips from all over the film (kept by the server: another file costs no new download). */
    const wholeFilm = (cues: Cue[], thorough: boolean) =>
      ask(() => syncToAudio(serverUrl, baseSrc, cues, ctrl.signal, audioIdx, thorough, true));
    try {
      await Promise.all([
        queryClient.cancelQueries({ queryKey: quickKey }),
        queryClient.cancelQueries({ queryKey: fullKey }),
      ]);
      const [file, others] = await Promise.all([
        syncCues
          ? { cues: syncCues, complete: true }
          : queryClient.fetchQuery(subtitleFile(activeSub)).catch(() => null),
        // The button should start listening at once.
        otherFiles(6, 2000),
      ]);
      if (ctrl.signal.aborted) return false;
      // Pressed before the lines had arrived, or a file with next to nothing in it.
      const cues = file?.complete && file.cues.length >= 10 ? file.cues : others[0]?.cues;
      if (!cues) {
        setNotice(t('player.syncNotReady'));
        return false;
      }
      const own = cues === others[0]?.cues ? others[0].url : activeSub;
      const rest = others.filter((o) => o.url !== own);
      // First the stretch where the viewer is (what is already converted, or else read from the
      // file), looking further away too when nothing fits nearby.
      const at = away ? timeRef.current : (video.current?.currentTime ?? 0);
      let result = await ask(() =>
        syncToAudio(
          serverUrl,
          baseSrc,
          cues,
          ctrl.signal,
          audioIdx,
          true,
          false,
          true,
          at,
          audioTiming ? offsetAt(audioTiming, Math.max(0, at - 50)) : undefined,
          !convert,
          rest.map((o) => o.cues),
          away,
        ),
      );
      if (ctrl.signal.aborted) return false;
      let url = own;
      if (result?.alternative !== undefined) url = rest[result.alternative]?.url ?? own;
      const here = good(result);
      if (!here) {
        // A file made for another version fits nowhere: the others are fitted to the same clips
        // before more of the film is listened to. (Up to an hour, one round has it all.)
        const film = (away ? filmLength : (video.current?.duration ?? 0)) > 3600;
        rounds: for (const thorough of film ? [false, true] : [true])
          for (const o of [{ url: own, cues }, ...rest]) {
            result = await wholeFilm(o.cues, thorough);
            url = o.url;
            if (good(result) || ctrl.signal.aborted) break rounds;
          }
        if (ctrl.signal.aborted) return false;
      }
      const sure = good(result);
      mark(
        `subtitle sync (button): ${sure ? `${result!.offset.toFixed(1)} s${url === activeSub ? '' : ', another file'}` : 'no answer'} after ${seconds(started)}`,
      );
      if (!sure) {
        setNotice(t('player.syncUnsure'));
        return false;
      }
      if (url !== activeSub) takeFittingFile(url, result!);
      else if (here) {
        // What the viewer asked for wins over any earlier answer for this part of the film;
        // with nothing measured yet, it is the timing of the whole film.
        if (!firstTiming) {
          queryClient.setQueryData(fullKey, result);
          queryClient.setQueryData(quickKey, result);
        }
        addExact(result);
        const points = measuredFrom(result!, at);
        setMeasured((prev) => ({
          key: syncKey,
          list: addMeasured(prev.key === syncKey ? prev.list : [], points),
        }));
      } else {
        // Measured over the whole film: replaces what single stretches had said, and is kept for
        // next time (what fits only here may not fit the start of a file made for another cut).
        setMeasured({ key: syncKey, list: [] });
        queryClient.setQueryData(fullKey, result);
        setSync(syncKey, result);
      }
      setNotice(t('player.syncDone'));
      return true;
    } catch {
      if (!ctrl.signal.aborted) setNotice(t('player.syncUnsure'));
      return false;
    } finally {
      if (syncRun.current === ctrl) syncRun.current = null;
      setSyncBusy(false);
    }
  };

  /**
   * The viewer says what is wrong; this tries to put it right without more questions: a
   * wrong source is never offered again for the title and the next one starts from the same
   * moment, other ids are searched when sources run low, wrong subtitles are replaced, and
   * out-of-sync ones are lined up with the audio.
   */
  const fixProblem = async (problem: Problem) => {
    setMenu(null);
    const subtitlesLeft = subtitleUrls.filter((u) => u !== activeSub && !skippedSubs.has(u)).length;
    const steps = planFix(problem, {
      sourcesLeft: (ranked ?? []).filter(
        (s) => isPlayable(s) && !tried.has(s.href) && s.href !== current?.href,
      ).length,
      subtitlesLeft,
      subtitleInFile: activeInFile,
      canSyncAudio: syncAvailable && (syncCues?.length ?? 0) >= 10,
    });
    for (const step of steps) {
      if (step === 'banSource' && current) {
        addBanned(titleKey, current.href);
        addFailed(current.href);
        const el = video.current;
        if (el && el.currentTime > 1)
          pendingSeek.current = verifiedRef.current ? el.currentTime : startAtRef.current;
        const href = current.href;
        setFailedBefore((s) => new Set(s).add(href));
        setTried((s) => new Set(s).add(href));
        setChosen(null);
        setNotice(t('player.fix.source'));
      } else if (step === 'findOtherIds') {
        setNotice(t('player.fix.looking'));
        const ctrl = new AbortController();
        const ids = ((await alternatives?.(ctrl.signal).catch(() => [])) ?? []).slice(0, 3);
        const found = (
          await Promise.all(
            ids.map((id) => fetchStreamsForId(addons, request.kind, id, ctrl.signal)),
          )
        ).flat();
        queryClient.setQueriesData<Candidate[]>(
          { queryKey: ['streams', videoKeyOf(request.kind, request.imdbId, ep)] },
          (old) => {
            const have = new Set((old ?? []).map(sourceKey));
            const added = found.filter((s) => !have.has(sourceKey(s)));
            return added.length ? [...(old ?? []), ...added] : old;
          },
        );
        setNotice(found.length ? t('player.fix.found', { n: found.length }) : t('player.fix.none'));
      } else if (step === 'banSubtitle' && activeSub) {
        addBannedSub(titleKey, activeSub);
      } else if (step === 'nextSubtitle') {
        nextSubtitle();
        setNotice(t('player.fix.subtitle'));
      } else if (step === 'syncAudio') {
        const sure = await runSync();
        if (shouldTryAnother(sure, subtitlesLeft)) {
          nextSubtitle();
          setNotice(t('player.fix.subtitle'));
        }
      } else if (step === 'exploreSources') {
        setNotice(t('player.fix.noMoreSubs'));
      }
      // 'nextSource' needs nothing: with the source out of the list, the next one starts.
    }
  };
  // The first measure found nothing to trust: the thorough one (the button's) runs by itself,
  // once for each file and subtitle, so nobody has to press for it.
  const autoAsked = useRef<string | null>(null);
  const wantsFullSync = syncFailed && syncAvailable;
  useEffect(() => {
    if (!wantsFullSync || autoAsked.current === syncKey) return;
    const id = setTimeout(() => {
      autoAsked.current = syncKey;
      void runSync();
    }, 0);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per subtitle and file
  }, [wantsFullSync, syncKey]);

  const lastSubtitle = useRef<string | null>(null);
  const toggleSubtitles = useCallback(() => {
    if (subtitleId) {
      lastSubtitle.current = subtitleId;
      setSubtitleChoice(null);
    } else {
      setSubtitleChoice(lastSubtitle.current ?? subtitleOptions[0]?.id ?? null);
    }
  }, [subtitleId, subtitleOptions]);

  const { open: episodesOpen, close: closeEpisodes, toggle: toggleEpisodes } = episodes;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest('input, textarea, select')) return;
      if (casting) return; // the panel's own buttons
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
        ...(hasEpisodes ? { e: toggleEpisodes } : {}),
        Escape: () =>
          menu
            ? setMenu(null)
            : episodesOpen
              ? closeEpisodes()
              : !document.fullscreenElement && close(),
      };
      const action = keys[e.key];
      if (!action) return;
      e.preventDefault();
      action();
      poke();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    casting,
    togglePlay,
    seekBy,
    toggleFullscreen,
    toggleSubtitles,
    goNext,
    close,
    menu,
    poke,
    hasEpisodes,
    episodesOpen,
    closeEpisodes,
    toggleEpisodes,
  ]);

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

  // ── No sound? ──────────────────────────────────────────────────────────────
  // A file whose audio the browser can't decode plays the picture in silence and
  // raises no error. A few seconds in, ask the browser whether it decoded any audio;
  // if not, convert it on the server (AAC) or move to the next source, from the same
  // moment either way.
  const audioChecked = useRef<string | null>(null);
  // The server's own conversion always comes out as AAC, which every browser plays: the
  // check below can only say "none" for a file with no audio track, and the server has already
  // said whether there is one. Waiting two more seconds of playback for it is waiting for nothing.
  const audioTrusted = convert && Boolean(mediaQ.data && mediaQ.data.audio.length > 0);
  useEffect(() => {
    if (audioTrusted) return;
    if (!hasStarted || !src || !currentHref || audioChecked.current === src) return;
    const el = video.current;
    if (!el) return;
    const href = currentHref;
    const from = el.currentTime;
    const id = setInterval(() => {
      if (el.paused || el.currentTime - from < AUDIO_CHECK_SECONDS) return;
      clearInterval(id);
      audioChecked.current = src;
      const verdict = audioVerdict({
        fileHasAudio: mediaQ.data ? mediaQ.data.audio.length > 0 : null,
        decoded: audioDecoded(el),
      });
      if (verdict === 'ok') {
        setAudioOkFor(src);
        return;
      }
      setNotice(t('player.noAudio'));
      // No audio track at all: converting can't help, so go straight to the next source.
      failRef.current(href, verdict === 'none' ? 'network' : 'media');
    }, 500);
    return () => clearInterval(id);
  }, [audioTrusted, hasStarted, src, currentHref, mediaQ.data, t]);

  // ── Pre-flight: show the video once it plays, has sound and its subtitles are settled ──
  const subsSettled = subtitlesSettled({
    wanted: Boolean(wantedLang) && Boolean(current),
    synced: subsHere,
    exploring: explorer === 'exploring',
    status: subtitleStatus,
    hasActiveFile: Boolean(activeSub),
    fileLoaded: Boolean(cuesQ.data),
    fileFailed: cuesQ.isError,
  });
  const preflightDone =
    startedFor !== null &&
    startedFor === currentHref &&
    (audioOkFor === src || audioTrusted) &&
    mediaDone &&
    subsSettled;
  // What the video is still waiting for, for "Copy diagnostics" (a slow start says why).
  const holdReason = [
    startedFor === null || startedFor !== currentHref ? 'playing' : '',
    audioOkFor !== src && !audioTrusted ? 'sound check' : '',
    !mediaDone ? 'reading the file' : '',
    !subsSettled
      ? `subtitles (${
          subsHere === null
            ? 'finding out if this source has them'
            : explorer === 'exploring'
              ? 'looking at other sources'
              : (subtitleStatus ?? 'loading the file')
        })`
      : '',
  ]
    .filter(Boolean)
    .join(', ');
  const holdRef = useRef('');
  useEffect(() => {
    holdRef.current = holdReason;
  });
  // Once the checks pass (or there is nothing left to check), the video is shown for good.
  if (!verified && (preflightDone || noSourceLeft)) setVerified(true);
  useEffect(() => {
    if (!verified || revealed.current) return;
    revealed.current = true;
    const el = video.current;
    if (!el) return;
    el.muted = prefs.muted;
    if (deviceMode && !prefs.muted) checkSound();
    // It played muted behind the loader: go back to where the viewer meant to start.
    if (!hlsRef.current && el.currentTime > startAtRef.current + 1.5) {
      el.currentTime = startAtRef.current;
    }
  }, [verified, prefs.muted, deviceMode, checkSound]);
  // The search for a source with the viewer's subtitles is waited for a little, then goes on
  // with the video on screen, and switches source when it finds one.
  const exploring = explorer === 'exploring';
  useEffect(() => {
    if (verified || !startedFor || !exploring) return;
    const id = setTimeout(() => {
      mark(`shown without waiting longer for: ${holdRef.current || 'nothing'}`);
      setVerified(true);
    }, EXPLORE_WAIT_MS);
    return () => clearTimeout(id);
  }, [verified, startedFor, exploring]);
  // Never hold the viewer for long: whatever is still unsettled finishes in the background.
  useEffect(() => {
    // The server gives up reading the tracks by itself, so this wait ends.
    if (verified || !startedFor || !mediaDone) return;
    const id = setTimeout(
      () => {
        mark(`shown without waiting longer for: ${holdRef.current || 'nothing'}`);
        setVerified(true);
      },
      deviceMode ? DEVICE_PREFLIGHT_MS : PREFLIGHT_MAX_MS,
    );
    return () => clearTimeout(id);
  }, [verified, startedFor, mediaDone, deviceMode]);

  useEffect(() => {
    if (startedFor) mark(`playing (hidden until checked) after ${seconds(openedAt)}`);
  }, [startedFor, openedAt]);
  useEffect(() => {
    if (verified) mark(`video shown after ${seconds(openedAt)}`);
  }, [verified, openedAt]);
  // Offered on the loader once the wait is clearly long.
  const [slowStart, setSlowStart] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setSlowStart(true), 10_000);
    return () => clearTimeout(id);
  }, []);

  // ── Media element events ───────────────────────────────────────────────────
  const onPlaying = () => {
    loaded.current = true;
    setReady(true);
    setBuffering(false);
    setPlaying(true);
    if (started.current || !current) return;
    started.current = true;
    setHasStarted(true);
    setStartedFor(current.href);
    setChosen(current.href);
    setPreferred(titleKey, {
      href: current.href,
      bingeGroup: current.bingeGroup,
      fp: fingerprintOf(current, current.info),
    });
  };

  const onWaiting = () => {
    setBuffering(true);
    if (!started.current || !current || hlsInfo.levels.length > 1) return; // HLS adapts by itself
    if (Date.now() - lastSeek.current < 4000) return; // buffering after a seek is normal
    const now = Date.now();
    stalls.current = [...stalls.current.filter((x) => now - x < 60_000), now];
    if (stalls.current.length < 3) return;
    // On the phone a new source takes longer to open than this one to go on.
    if (deviceMode && stalls.current.length < 6) return;
    // First a quicker source with the same picture; a lower one only when there is none.
    if (!deviceMode && swapForFaster()) {
      stalls.current = [];
      return;
    }
    // Once is enough: every change reloads the video.
    if (hadStall.current || stalls.current.length < 4) return;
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
    // The debrid service answered with its short "can't open this" clip instead of the film.
    if (
      current &&
      !isHlsUrl(src ?? '') &&
      looksLikeErrorClip(el.duration, request.runtimeMin, current.href)
    ) {
      setNotice(t('player.sourceNotReady'));
      fail(current.href, 'network');
      return;
    }
    setDuration(el.duration || 0);
    el.playbackRate = rate;
    el.volume = prefs.volume;
    el.muted = !verifiedRef.current || prefs.muted;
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
    lastData.current = Date.now();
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
    setFailedBefore(getBanned(titleKey)); // what was reported as wrong stays out
    setTried(new Set());
    setSlowOnes(new Set());
    setTranscodes(new Set());
  };

  // ── Server setup (torrents) ────────────────────────────────────────────────
  const saveServer = (url: string) => {
    setServerUrl(url);
    setServerState(getServerUrl());
    void queryClient.invalidateQueries({ queryKey: ['streaming-server'] });
    setTried(new Set());
  };

  // The browser refused to start by itself (low power mode, for one): it takes a tap.
  const needsTap = deviceMode && ready && !hasStarted && !playing && !buffering && !noSourceLeft;

  // ── What to show ───────────────────────────────────────────────────────────
  const status = loadingStreams
    ? t('player.findingSource')
    : current?.kind === 'torrent' && !baseSrc
      ? t('player.connecting')
      : convert && !hasStarted
        ? t('player.converting')
        : !hasStarted && !ready
          ? t('player.starting')
          : !verified
            ? t('player.preparing')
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

  const thisSeason = useSeason(request.tmdbId, ep && !mobile.touch ? ep.season : null);
  const episodeName = thisSeason.data?.episodes.find((e) => e.episode_number === ep?.episode)?.name;
  const subtitle = ep ? [episodeLabel(ep), episodeName].filter(Boolean).join(' · ') : null;
  const onTv = inTvApp || away;
  const tvFit = prefs.videoFit === 'stretch' ? 'fill' : prefs.videoFit;
  const nextFit = () => {
    const fits = onTv ? VIDEO_FITS.filter((f) => f !== 'stretch') : VIDEO_FITS;
    const fit = fits[(fits.indexOf(onTv ? tvFit : prefs.videoFit) + 1) % fits.length]!;
    setPrefs({ videoFit: fit });
    setNotice(t(`player.fit.${fit}`));
  };
  const togglePip = () =>
    document.pictureInPictureElement
      ? void document.exitPictureInPicture()
      : void video.current?.requestPictureInPicture().catch(() => {});
  const pct = (v: number) => (duration ? `${(v / duration) * 100}%` : '0%');

  /** What can be changed while it plays: the menu here, and the same one on a television. */
  const options: Options = {
    audios: audioOptions,
    otherAudios: otherAudios,
    preferAudio: preferLang
      ? {
          label: t('player.audioPrefer', { lang: languageName(preferLang, lang) }),
          on: Boolean(prefs.audioLang) && baseLang(prefs.audioLang) === baseLang(preferLang),
        }
      : null,
    onPreferAudio: (on) => setPrefs({ audioLang: on && preferLang ? baseLang(preferLang) : '' }),
    audioId: audioHunt
      ? `${OTHER_AUDIO}${audioHunt.lang}`
      : fileAudio
        ? String(audioIdx)
        : hlsInfo.audioId,
    onAudio: chooseAudio,
    subtitles: subtitleOptions,
    subtitleId: subtitleId,
    onSubtitle: chooseSubtitle,
    subtitleStatus: subtitleStatus,
    onSubtitleNext: activeSub && subtitleUrls.length > 1 ? nextSubtitle : undefined,
    subtitleSize: prefs.subtitleSize,
    onSubtitleSize: (s) => setPrefs({ subtitleSize: s }),
    subtitleBackground: prefs.subtitleBackground,
    onSubtitleBackground: (v) => setPrefs({ subtitleBackground: v }),
    subtitleDelay: subtitleDelay,
    onSubtitleDelay: setSubtitleDelay,
    subtitleSpeed: activeSub ? subtitleSpeed : null,
    subtitleAutoSpeed: autoSpeedLabel,
    onSubtitleSpeed: (speed) => setSpeedPick({ url: activeSub, speed }),
    onReport: (problem) => void fixProblem(problem),
    qualities: hlsInfo.levels,
    qualityId: hlsInfo.levelId,
    onQuality: (id) => {
      if (!hlsRef.current) return;
      hlsRef.current.currentLevel = id === 'auto' ? -1 : Number(id);
      setHlsInfo((h) => ({ ...h, levelId: id }));
    },
    rate: rate,
    onRate: (r) => video.current && (video.current.playbackRate = r),
  };

  return (
    <div
      ref={container}
      role="dialog"
      aria-modal="true"
      aria-label={request.title}
      onMouseMove={poke}
      onTouchStart={onTouch}
      style={
        mobile.rotated
          ? {
              top: 0,
              left: '100vw',
              width: '100dvh',
              height: '100dvw',
              transformOrigin: 'top left',
              transform: 'rotate(90deg)',
            }
          : { inset: 0 }
      }
      className={`fixed z-[100] touch-manipulation overflow-hidden bg-black text-white select-none ${showControls ? '' : 'cursor-none'}`}
    >
      {onPhone && request.backdrop && !hasStarted && (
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
        muted={!verified || prefs.muted}
        style={{ scale: barZoom }}
        className={`absolute inset-0 size-full bg-transparent transition-[scale] duration-300 ${VIDEO_FIT_CLASS[prefs.videoFit] ?? 'object-contain'}`}
        onClick={onTap}
        onDoubleClick={mobile.touch ? undefined : toggleFullscreen}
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
          // Not while it is held muted behind the loader: that isn't the viewer's choice.
          const el = video.current;
          if (el && verifiedRef.current && !isHeld())
            setPrefs({ volume: el.volume, muted: el.muted });
        }}
        onError={() => {
          // Ignore errors from a previous source still unloading.
          const el = video.current;
          if (!el?.error || !src || !currentHref) return;
          if (isHlsUrl(src)) {
            // The browser gave up on a piece it could not read (hls.js doesn't see this one):
            // start the player again from where it stopped, and only then give the source up.
            const hls = hlsRef.current;
            if (!hls) return;
            if (mediaRecoveries.current++ < 3) hls.recoverMediaError();
            else fail(currentHref, 'media');
            return;
          }
          if (el.getAttribute('src') !== src) return;
          fail(currentHref, 'media');
        }}
      />

      {/* Pre-flight: the video plays under this until its sound and subtitles are checked. */}
      {!onPhone && (
        <PcLoading
          show={!verified && !noSourceLeft}
          kind={request.kind}
          id={request.tmdbId}
          title={request.title}
          subtitle={subtitle}
          backdrop={request.backdrop}
          status={status}
          stats={statsLine}
        />
      )}
      {onPhone && !verified && hasStarted && !noSourceLeft && (
        <div className="absolute inset-0 z-[70] bg-black">
          {request.backdrop && (
            <img
              src={request.backdrop}
              alt=""
              className="absolute inset-0 size-full object-cover opacity-30"
            />
          )}
          <button
            type="button"
            onClick={close}
            aria-label={t('common.close')}
            className="absolute top-4 left-4 grid size-11 place-items-center rounded-full bg-black/50 backdrop-blur hover:bg-black/70"
          >
            <Icon name="back" className="size-6" />
          </button>
        </div>
      )}

      {slowStart && !verified && !noSourceLeft && (
        <CopyDiagnostics className="pc:right-10 pc:bottom-14 pc:left-auto pc:translate-x-0 absolute bottom-6 left-1/2 z-[72] -translate-x-1/2 rounded-full bg-black/60 px-4 py-2 text-xs whitespace-nowrap backdrop-blur hover:bg-black/80" />
      )}

      {soundOff && !status && (
        <button
          type="button"
          onClick={soundOn}
          className="absolute top-20 left-1/2 z-[73] flex h-12 -translate-x-1/2 items-center gap-2 rounded-full bg-white px-5 font-semibold whitespace-nowrap text-black shadow-xl active:scale-95"
        >
          <Icon name="mute" className="size-6" />
          {t('player.tapForSound')}
        </button>
      )}

      {casting && (
        <CastPanel
          tv={tv}
          title={request.title}
          subtitle={subtitle}
          onStop={stopCast}
          onSubtitles={() => setMenu(menu ? null : 'subtitles')}
          onNext={next ? goNext : undefined}
          countdown={countdown}
          onlyTorrents={
            Boolean(ranked) && !tvSources(ranked!, currentHref, getBanned(titleKey)).length
          }
        />
      )}

      {away && (
        <TvFilmMenu
          {...options}
          audioId={audioHunt ? `${OTHER_AUDIO}${audioHunt.lang}` : String(audioIdx)}
          onSync={() => (activeInFile ? setNotice(t('player.syncAlready')) : void runSync())}
          syncing={syncBusy || syncing}
          fit={inTvApp && !window.CouchTV?.fit ? undefined : { now: tvFit, next: nextFit }}
          paused={tv.paused}
          // By the hundredth: it is sent again whenever it changes.
          played={tv.duration ? Math.round((100 * tv.time) / tv.duration) / 100 : 0}
          series={
            ep && request.seasons?.length
              ? {
                  id: request.tmdbId,
                  seasons: request.seasons,
                  current: ep,
                  picture: request.backdrop?.replace('/w1280/', '/w500/'),
                  onPlay: playEpisode,
                }
              : undefined
          }
          onNext={next ? goNext : undefined}
          countdown={countdown}
          onEnough={close}
        />
      )}

      {/* Subtitles */}
      {cueText && (
        <div
          className={`pointer-events-none absolute inset-x-0 z-[55] flex justify-center px-6 text-center transition-[bottom] ${
            showControls ? 'pc:bottom-40 bottom-28 sm:bottom-32' : 'bottom-10 sm:bottom-14'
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
        (onPhone || verified) &&
        !needsTap &&
        !noStreams &&
        !exhausted &&
        !onlyTorrentsNoServer && (
          <div className="pointer-events-none absolute inset-0 z-[71] grid place-items-center">
            <div className="flex flex-col items-center gap-2">
              <LogoLoader size={hasStarted ? 'md' : 'lg'} label={status} />
              {statsLine && <p className="text-xs text-white/60 tabular-nums">{statsLine}</p>}
            </div>
          </div>
        )}
      {/* Phones: big back / play / forward in the middle, under the thumbs. */}
      {mobile.touch && hasStarted && verified && !buffering && menu === null && (
        <div
          className={`pointer-events-none absolute inset-0 z-[56] flex items-center justify-center gap-10 transition-opacity ${
            showControls && countdown === null ? 'opacity-100' : 'invisible opacity-0'
          }`}
        >
          <CenterButton icon="back10" label={t('player.back10')} onClick={() => seekBy(-10)} />
          <CenterButton
            big
            icon={playing ? 'pause' : 'play'}
            label={t(playing ? 'player.pause' : 'player.play')}
            onClick={togglePlay}
          />
          <CenterButton icon="fwd10" label={t('player.fwd10')} onClick={() => seekBy(10)} />
        </div>
      )}
      {(!mobile.touch || needsTap) &&
        (hasStarted || ready) &&
        (onPhone || verified) &&
        !playing &&
        !buffering &&
        menu === null &&
        countdown === null && (
          <button
            type="button"
            onClick={togglePlay}
            aria-label={t('player.play')}
            className="pc:size-24 pc:bg-black/35 pc:hover:scale-105 pc:hover:bg-black/50 absolute top-1/2 left-1/2 z-[72] grid size-20 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-black/50 backdrop-blur transition-[background-color,scale] duration-200 hover:bg-black/70"
          >
            <Icon name="play" className="size-10" />
          </button>
        )}

      {/* Problems */}
      {noSourceLeft && (
        <div className="absolute inset-0 grid place-items-center overflow-y-auto p-6">
          <div className="cp-dialog app:p-9 flex w-full max-w-md flex-col gap-4 rounded-2xl bg-neutral-900/90 p-6 ring-1 ring-white/10">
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
                    <CopyDiagnostics className="rounded-full bg-white/10 px-4 py-2 text-sm hover:bg-white/20" />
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
        <div className="pc:right-10 pc:bottom-44 pc:z-[58] absolute right-4 bottom-28 z-10 flex items-center gap-2 sm:right-8 sm:bottom-32">
          {countdown !== null && (
            <button
              type="button"
              onClick={() => setCountdown(null)}
              className="pc:rounded-full pc:px-5 pc:py-3 pc:font-semibold rounded-lg px-3 py-2 text-sm text-white/80 hover:bg-white/10"
            >
              {t('player.cancel')}
            </button>
          )}
          <button
            type="button"
            onClick={goNext}
            className="pc:rounded-full pc:px-6 pc:py-3 flex items-center gap-2 rounded-lg bg-white px-4 py-2.5 font-semibold text-black shadow-xl hover:bg-white/90"
          >
            <Icon name="next" className="size-5" />
            {countdown !== null
              ? t('player.nextIn', { n: countdown })
              : `${t('player.nextEpisode')} · ${episodeLabel(next)}`}
          </button>
        </div>
      )}

      {notice && (
        <div className="cp-notice pc:top-8 pc:z-[74] pc:rounded-full pc:px-5 pc:py-3 pc:font-medium absolute top-20 left-1/2 z-20 -translate-x-1/2 rounded-lg bg-neutral-900/90 px-4 py-2 text-sm ring-1 ring-white/10">
          {notice}
        </div>
      )}

      {/* Top bar */}
      {!onPhone && (
        <div
          className={`absolute inset-x-0 top-0 z-[71] flex items-center gap-4 px-10 pt-7 pb-16 transition-[opacity,visibility] duration-300 ${
            verified ? 'bg-gradient-to-b from-black/70 to-transparent' : ''
          } ${showControls || !verified ? 'opacity-100' : 'invisible opacity-0'}`}
        >
          <button
            type="button"
            onClick={close}
            aria-label={t('player.back')}
            title={t('player.back')}
            className="cp-glass-light grid size-12 shrink-0 place-items-center rounded-full transition-[scale] duration-200 hover:scale-105 active:scale-95"
          >
            <Icon name="back" className="size-6" />
          </button>
          {/* While it opens the name is already on the picture, much larger. */}
          {(verified || noSourceLeft) && (
            <div className="min-w-0">
              <p className="truncate text-lg font-semibold tracking-[-0.01em]">{request.title}</p>
              {subtitle && <p className="truncate text-sm text-white/70">{subtitle}</p>}
            </div>
          )}
        </div>
      )}
      {onPhone && (
        <div
          className={`absolute inset-x-0 top-0 z-[57] flex items-center gap-3 bg-gradient-to-b from-black/80 to-transparent p-3 pt-[max(0.75rem,env(safe-area-inset-top))] pr-[max(0.75rem,env(safe-area-inset-right))] pl-[max(0.75rem,env(safe-area-inset-left))] transition-opacity sm:p-6 ${
            showControls ? 'opacity-100' : 'pointer-events-none opacity-0'
          }`}
        >
          <CtrlButton icon="back" label={t('player.back')} onClick={close} />
          <div className="min-w-0">
            <p className="truncate text-lg font-semibold sm:text-xl">{request.title}</p>
            {subtitle && <p className="text-sm text-white/70">{subtitle}</p>}
          </div>
          <div className="flex-1" />
          <CtrlButton icon="tv" label={t('cast.button')} onClick={openCast} />
        </div>
      )}

      {/* Bottom controls */}
      {!onPhone && verified && !noSourceLeft && (
        <PcControls
          show={showControls}
          playing={playing}
          time={time}
          duration={duration}
          buffered={bufferedEnd}
          volume={prefs.volume}
          muted={prefs.muted}
          onPlay={togglePlay}
          onSeek={(to) => {
            if (video.current) video.current.currentTime = to;
            setTime(to);
          }}
          onVolume={(v) => {
            const el = video.current;
            if (!el) return;
            el.volume = v;
            el.muted = v === 0;
          }}
          onMute={() => video.current && (video.current.muted = !video.current.muted)}
          onNext={next ? goNext : undefined}
        >
          {hasEpisodes && (
            <span
              onMouseEnter={() => menu === null && episodes.enter()}
              onMouseLeave={episodes.leave}
            >
              <PcButton
                icon="episodes"
                label={t('details.episodes')}
                on={episodes.open}
                onClick={() => {
                  setMenu(null);
                  episodes.toggle();
                }}
              />
            </span>
          )}
          <PcButton
            icon="cc"
            label={t('player.tracks')}
            on={Boolean(subtitleId)}
            onClick={() => {
              episodes.close();
              setMenu(menu === 'subtitles' ? null : 'subtitles');
            }}
          />
          {syncAvailable && (
            <PcButton
              icon="sync"
              label={t('player.syncSubtitles')}
              onClick={() => (activeInFile ? setNotice(t('player.syncAlready')) : void runSync())}
              spinning={syncBusy || syncing}
            />
          )}
          <PcButton
            icon="aspect"
            label={t(`player.fit.${prefs.videoFit}`)}
            on={prefs.videoFit !== 'fit'}
            onClick={nextFit}
          />
          <PcButton
            icon="settings"
            label={t('player.settings')}
            on={menu !== null && menu !== 'subtitles'}
            onClick={() => {
              episodes.close();
              setMenu(menu ? null : 'main');
            }}
          />
          {document.fullscreenEnabled && (
            <PcButton
              icon={fullscreen ? 'exitFullscreen' : 'fullscreen'}
              label={t('player.fullscreen')}
              onClick={toggleFullscreen}
            />
          )}
        </PcControls>
      )}
      {onPhone && (
        <div
          onClick={(e) => e.stopPropagation()}
          className={`absolute inset-x-0 bottom-0 z-[57] flex flex-col gap-2 bg-gradient-to-t from-black/90 via-black/50 to-transparent pt-16 pr-[max(0.75rem,env(safe-area-inset-right))] pb-[max(0.75rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))] transition-opacity sm:px-6 sm:pb-5 pointer-coarse:pt-6 ${
            showControls ? 'opacity-100' : 'pointer-events-none opacity-0'
          }`}
        >
          <div
            className="group relative flex h-5 items-center pointer-coarse:h-9 pointer-coarse:touch-none"
            onPointerDown={(e) => {
              if (e.pointerType === 'mouse') return;
              e.currentTarget.setPointerCapture(e.pointerId);
              scrub(e);
            }}
            onPointerMove={(e) => {
              if (e.pointerType !== 'mouse' && e.currentTarget.hasPointerCapture(e.pointerId))
                scrub(e);
            }}
          >
            {/* The handle a finger drags. */}
            <span
              aria-hidden
              className="bg-accent absolute z-10 hidden size-4 -translate-x-1/2 rounded-full shadow pointer-coarse:block"
              style={{ left: pct(time) }}
            />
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
              className="relative h-5 w-full cursor-pointer appearance-none bg-transparent opacity-0 group-hover:opacity-100 pointer-coarse:pointer-events-none pointer-coarse:group-hover:opacity-0 [&::-moz-range-thumb]:size-3.5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-white [&::-webkit-slider-thumb]:size-3.5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white"
            />
          </div>

          <div className="flex items-center gap-1 sm:gap-2">
            {/* On touch screens these are in the middle; the phone has its own volume. */}
            <div className="contents pointer-coarse:hidden">
              <CtrlButton
                icon={playing ? 'pause' : 'play'}
                label={t(playing ? 'player.pause' : 'player.play')}
                onClick={togglePlay}
              />
              <CtrlButton icon="back10" label={t('player.back10')} onClick={() => seekBy(-10)} />
              <CtrlButton icon="fwd10" label={t('player.fwd10')} onClick={() => seekBy(10)} />
            </div>
            <div className="group/vol flex items-center pointer-coarse:hidden">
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
            {hasEpisodes && (
              <span
                onMouseEnter={() => menu === null && episodes.enter()}
                onMouseLeave={episodes.leave}
              >
                <CtrlButton
                  icon="episodes"
                  label={t('details.episodes')}
                  onClick={() => {
                    setMenu(null);
                    episodes.toggle();
                  }}
                  active={episodes.open}
                />
              </span>
            )}
            <CtrlButton
              icon="cc"
              label={t('player.tracks')}
              onClick={() => {
                episodes.close();
                setMenu(menu === 'subtitles' ? null : 'subtitles');
              }}
              active={Boolean(subtitleId)}
            />
            {syncAvailable && (
              <CtrlButton
                icon="sync"
                label={t('player.syncSubtitles')}
                onClick={() => (activeInFile ? setNotice(t('player.syncAlready')) : void runSync())}
                spinning={syncBusy || syncing}
              />
            )}
            <CtrlButton icon="aspect" label={t(`player.fit.${prefs.videoFit}`)} onClick={nextFit} />
            <CtrlButton
              icon="settings"
              label={t('player.settings')}
              onClick={() => {
                episodes.close();
                setMenu(menu ? null : 'main');
              }}
            />
            {!mobile.phone && 'pictureInPictureEnabled' in document && (
              <CtrlButton icon="pip" label={t('player.pip')} onClick={togglePip} />
            )}
            {mobile.canTurn && (
              <CtrlButton icon="restart" label={t('player.rotate')} onClick={mobile.toggleTurn} />
            )}
            {document.fullscreenEnabled && (
              <CtrlButton
                icon={fullscreen ? 'exitFullscreen' : 'fullscreen'}
                label={t('player.fullscreen')}
                onClick={toggleFullscreen}
              />
            )}
          </div>
        </div>
      )}

      {episodes.open && hasEpisodes && ep && (
        <EpisodesPanel
          tvId={request.tmdbId}
          seasons={request.seasons!}
          current={ep}
          played={duration ? time / duration : 0}
          onPick={playEpisode}
          onEnter={episodes.enter}
          onLeave={episodes.leave}
        />
      )}
      {menu && ranked && (
        // Over the panel of the television, when that is open; a press outside closes it.
        <div
          className={casting ? 'absolute inset-0 z-[76]' : 'contents'}
          onClick={() => setMenu(null)}
        >
          <SettingsMenu page={menu} onPage={setMenu} {...options} />
        </div>
      )}
      {/* Searching and reading go on silently (the settings menu says how they are doing);
          only a language picked by hand that has no working file is said over the video. */}
      {subtitleStatus === 'failed' && subtitleChoice !== undefined && menu === null && (
        <p className="absolute top-20 right-4 rounded-lg bg-neutral-900/90 px-3 py-2 text-xs ring-1 ring-white/10">
          {t('player.subtitleNone')}
        </p>
      )}
    </div>
  );
}

/**
 * Did the browser decode any audio from the playing file? null when it can't tell.
 * (Decoding happens even when muted, so a muted viewer doesn't trigger a switch.)
 */
function audioDecoded(el: HTMLVideoElement): boolean | null {
  const v = el as HTMLVideoElement & {
    mozHasAudio?: boolean;
    webkitAudioDecodedByteCount?: number;
    audioTracks?: { length: number };
  };
  if (typeof v.mozHasAudio === 'boolean') return v.mozHasAudio;
  if (typeof v.webkitAudioDecodedByteCount === 'number') return v.webkitAudioDecodedByteCount > 0;
  if (v.audioTracks) return v.audioTracks.length > 0;
  return null;
}

function CtrlButton({
  icon,
  label,
  onClick,
  active,
  spinning,
}: {
  icon: IconName;
  label: string;
  onClick: () => void;
  active?: boolean;
  spinning?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`pc:hover:scale-110 grid size-10 shrink-0 place-items-center rounded-full transition-[background-color,transform] duration-200 hover:bg-white/15 active:scale-90 sm:size-11 ${
        active ? 'text-accent' : ''
      }`}
    >
      <Icon name={icon} className={`size-6 sm:size-7 ${spinning ? 'animate-spin' : ''}`} />
    </button>
  );
}

function CenterButton({
  icon,
  label,
  onClick,
  big,
}: {
  icon: IconName;
  label: string;
  onClick: () => void;
  big?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={`pointer-events-auto grid place-items-center rounded-full bg-black/50 backdrop-blur active:scale-90 ${
        big ? 'size-18' : 'size-14'
      }`}
    >
      <Icon name={icon} className="size-8" />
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
