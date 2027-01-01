import {
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import type HlsType from 'hls.js';
import { PotatoLogo } from '@/components/PotatoLogo';
import type { AddonStream } from '@/features/addons/stremio';
import { estimateBandwidth } from '@/features/player/device';
import { Icon } from '@/features/player/icons';
import { goFullscreen } from '@/features/player/mobile';
import { PcButton, PcControls } from '@/features/player/PcPlayer';
import { loadPrefs, savePrefs } from '@/features/player/prefs';
import { StreamGate } from '@/features/player/StreamGate';
import { useI18n } from '@/i18n/i18n';
import { LiveRoom } from './LiveRoom';
import { betterThan, isSlated, markSlated, unreachable } from './probe';
import { isRelayed } from './relay';
import { bitrateOf, sourceChannel } from './sports';

/** Stops for loading, within a minute, after which a lighter source is taken. */
const STALLS = 3;

/** A picture that stands still this long is given up on. */
const STUCK_MS = 10_000;

/** When nothing plays, the links are asked for again by themselves, after these waits in ms. */
const RETRIES = [2_000];

/**
 * A picture that is dark and does not move for this many seconds is a notice (`Want to continue
 * watching? …`) that a source puts in place of the channel: the next source is taken.
 */
/** How long a picture has played before a better one may replace it, in ms. */
const UPGRADE_AFTER_MS = 20_000;
/** How long a game that left the list is still shown before it is said to be over, in ms. */
const GONE_AFTER_MS = 15_000;
const NOTICE_S = 5;

/** A notice after a picture played this long (ms) is a link that ran out, not a bad source. */
const NOTICE_AFTER_MS = 90_000;

/** A link the probe could not reach: how long it has to show a picture, in ms. */
const START_UNREACHABLE_MS = 6_000;

/** Without a picture for this long, the channel is given up on: the viewer is told, not kept waiting. */
const GIVE_UP_MS = 60_000;

/** How long a source has to show a picture before the next one is tried. */
const START_MS = 15_000;
// The player of a television (Android) reaches what the page cannot (plain http, other sites'
// headers): a link the page's test could not open is not held to be down there.
const startFor = (href: string, native: boolean) =>
  unreachable.has(href) && !native ? START_UNREACHABLE_MS : START_MS;

/** How Android's player says it is going. */
type NativeState = {
  event?: string;
  time: number;
  duration: number;
  moving: boolean;
};

type Props = {
  title: string;
  poster: string | null;
  /** The sources are still being looked for: more may join the list. */
  finding: boolean;
  failed: boolean;
  playable: AddonStream[];
  /** The addon no longer lists the match among those on now. */
  gone: boolean;
  /** In the app of the television: full screen, no chat, worked with the remote. */
  tv?: boolean;
  /** Without the chat beside the video (live TV channels have none). Default: with it. */
  noChat?: boolean;
  /** With the remote: up and down change the channel. */
  onZap?: (step: 1 | -1) => void;
  onRetry: () => void;
  onClose: () => void;
};

/** A source by its picture and weight only: not by the name its provider gives it. */
const quality = (s: AddonStream) => {
  const height = /x(\d{3,4})\b/.exec(`${s.name ?? ''} ${s.title ?? ''}`)?.[1];
  return [height && `${height}p`, `${Math.round(bitrateOf(s))} Mbps`].filter(Boolean).join(' · ');
};

/** Something live in our player: it holds one of the account's playing places, as a film does. */
export function LivePlayer(props: Props) {
  useEffect(() => {
    // As with a film: the decorations behind stop while it is open.
    document.documentElement.classList.add('cp-playing', 'cp-live');
    return () => document.documentElement.classList.remove('cp-playing', 'cp-live');
  }, []);
  return createPortal(
    <StreamGate onClose={props.onClose}>
      <Screen {...props} />
    </StreamGate>,
    document.body,
  );
}

/**
 * The player's screen and controls, without what only a film has. It is handed the transmissions
 * and chooses by the speed of the line, moving on by itself when one fails, never starts or
 * keeps stopping.
 */
function Screen({
  title,
  poster,
  finding,
  playable,
  gone,
  tv,
  noChat,
  onZap,
  onRetry,
  onClose,
}: Props) {
  const { t, lang } = useI18n();
  const container = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<HlsType | null>(null);
  const [at, setAt] = useState(0);
  const [startedFor, setStartedFor] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [sound, setSound] = useState(() => {
    const { volume, muted } = loadPrefs(lang);
    return { volume, muted };
  });
  const [fullscreen, setFullscreen] = useState(false);
  const [menu, setMenu] = useState(false);
  /** The chat beside the video can be put away: it stays connected. */
  const [chat, setChat] = useState(true);
  const [levels, setLevels] = useState<{ list: number[]; current: number }>({
    list: [],
    current: -1,
  });
  const [visible, setVisible] = useState(true);
  /** The video itself said there is no more. */
  const [finished, setFinished] = useState(false);
  // In the app of the television Android's own player draws it: in the page it stutters there.
  // Should none of the sources open in it, the page's player has its turn.
  const [inPage, setInPage] = useState(false);
  const native = tv && !inPage ? window.CouchTV : undefined;
  // A page on https can't read a plain http link (Android's player can): no time lost on those.
  const sources = useMemo(() => {
    const usable =
      native || window.location.protocol !== 'https:'
        ? playable
        : playable.filter((s) => !s.href.startsWith('http:') || isRelayed(s.href));
    // Those that showed a notice before are left out; if that leaves none, they are all there is.
    const clean = usable.filter((s) => !isSlated(s));
    return clean.length ? clean : usable;
  }, [playable, native]);
  // Waited on only while there is none to open.
  const loading = finding && at >= sources.length;
  const [gaveUp, setGaveUp] = useState(false);
  const current = loading || finished || gaveUp ? undefined : sources[at];
  /** How many times the links were asked for again since a picture was last shown. */
  const [tries, setTries] = useState(0);
  /** When the picture that is playing first showed. */
  const shownAt = useRef(0);
  const stuck = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** When it was paused: what plays on after a pause is what was said then, not what is on now. */
  const pausedAt = useRef<number | null>(null);
  const stalls = useRef<number[]>([]);
  const onStall = () => {
    if (!current || startedFor !== current.href) return;
    // Nothing more arriving: with the match over, that is the end; else another source.
    clearTimeout(stuck.current);
    stuck.current = setTimeout(() => (gone ? setFinished(true) : setAt(at + 1)), STUCK_MS);
    const now = Date.now();
    stalls.current = [...stalls.current.filter((t) => now - t < 60_000), now];
    if (stalls.current.length < STALLS) return;
    stalls.current = [];
    const lighter = sources.findIndex((s, i) => i !== at && bitrateOf(s) < bitrateOf(current));
    if (lighter >= 0) setAt(lighter);
  };
  const started = Boolean(current) && startedFor === current?.href;
  // The game is over (the schedule says so, and it is no longer on the list): the broadcast has
  // ended, whatever the channel still shows. A moment is given in case the list only blinked.
  useEffect(() => {
    if (!gone) return;
    const timer = setTimeout(() => setFinished(true), GONE_AFTER_MS);
    return () => clearTimeout(timer);
  }, [gone]);
  // Once on its feet, a clearly better picture of the same channel that turned up meanwhile
  // (it answered after the one playing) takes over: once, and never over the viewer's choice.
  const chosen = useRef(false);
  const upgraded = useRef(false);
  useEffect(() => {
    if (!started || !playing || upgraded.current || chosen.current) return;
    const timer = setInterval(() => {
      if (Date.now() - shownAt.current < UPGRADE_AFTER_MS) return;
      const better = betterThan(sources, at, sourceChannel);
      if (better < 0) return;
      upgraded.current = true;
      setAt(better);
    }, 5_000);
    return () => clearInterval(timer);
  }, [started, playing, sources, at]);
  // Over: it ended, or it played and no source has it any more, or there is nothing left of it.
  const over = finished || (!loading && !current && gone);
  // Nothing is playing and nothing is being looked for: links are asked for again a few times
  // before it is given up on, so a link that merely expired never shows as an error.
  const dead = !loading && !finished && !gone && !current;
  const recovering = dead && !gaveUp && tries < RETRIES.length;
  const nothing = !loading && !current && !over && !recovering;
  // A channel that shows no picture in this long is not kept loading: the viewer is told.
  useEffect(() => {
    if (started || gaveUp || over) return;
    const timer = setTimeout(() => setGaveUp(true), GIVE_UP_MS);
    return () => clearTimeout(timer);
  }, [started, gaveUp, over]);
  const showControls = visible || !playing || menu;

  const hideTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const poke = useCallback(() => {
    setVisible(true);
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setVisible(false), 3000);
  }, []);
  useEffect(() => () => clearTimeout(hideTimer.current), []);

  /** What Android's player says (MainActivity.say). */
  const onNative = useEffectEvent((s: NativeState, player: { begun: boolean; again: boolean }) => {
    if (s.event === 'ended') return setFinished(true);
    if (s.event === 'waiting') return onStall();
    if (s.event === 'pause') {
      clearTimeout(stuck.current);
      return setPlaying(false);
    }
    if (!s.moving) return;
    if (s.event === 'playing') {
      clearTimeout(stuck.current);
      setPlaying(true);
      poke();
    }
    if (player.begun || !current) return;
    player.begun = true;
    setTries(0);
    shownAt.current = Date.now();
    setStartedFor(current.href);
    setPlaying(true);
    poke();
    // It starts at the oldest the stream still has: go near what is happening now.
    if (s.duration - s.time > 30) native?.seek((s.duration - 15) * 1000);
  });

  const stillFinding = useEffectEvent(() => finding);

  useEffect(() => {
    if (!native || !current) return;
    stalls.current = [];
    const player = { begun: false, again: false };
    const next = () => {
      // None opened at all: the page's player tries them.
      if (at + 1 >= sources.length && !stillFinding() && startedFor === null && !player.again) {
        setInPage(true);
        setAt(0);
      } else setAt(at + 1);
    };
    let timer = setTimeout(next, startFor(current.href, Boolean(native)));
    const before = window.cpNative;
    window.cpNative = (s) => {
      if (s.event === 'error') {
        // After a long pause or stall the stream has moved on: once more from where it is now.
        if (player.begun && !player.again) {
          player.again = true;
          player.begun = false;
          clearTimeout(timer);
          timer = setTimeout(next, startFor(current.href, Boolean(native)));
          return native.load(current.href, 0, -1);
        }
        clearTimeout(timer);
        return next();
      }
      if (s.moving) clearTimeout(timer);
      onNative(s, player);
    };
    document.documentElement.classList.add('tv-live');
    native.load(current.href, 0, -1);
    return () => {
      clearTimeout(timer);
      clearTimeout(stuck.current);
      window.cpNative = before;
      native.stop();
      document.documentElement.classList.remove('tv-live');
    };
    // Only for another source: a new measure or render must not load it again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current, native]);

  useEffect(() => {
    const el = video.current;
    if (!el || !current || native) return;
    let cancelled = false;
    const next = () => {
      if (!cancelled) setAt((i) => i + 1);
    };
    stalls.current = [];
    const timer = setTimeout(next, startFor(current.href, Boolean(native)));
    const ready = () => {
      setTries(0);
      shownAt.current = Date.now();
      clearTimeout(timer);
      setStartedFor(current.href);
    };
    const prefs = loadPrefs(lang);
    el.volume = prefs.volume;
    el.muted = prefs.muted;
    el.addEventListener('loadeddata', ready);
    el.addEventListener('error', next);
    const byItself = () => {
      el.src = current.href;
      void el.play().catch(() => {});
    };
    if (/\.(mp4|webm)(\?|$)/i.test(current.href)) byItself();
    else
      void import('hls.js').then(({ default: Hls }) => {
        if (cancelled) return;
        // Safari without Media Source plays HLS by itself.
        if (!Hls.isSupported()) return byItself();
        const hls = new Hls({
          // Close to the edge: two pieces behind it, not three, and a quicker catch-up when late.
          liveSyncDurationCount: 2,
          liveMaxLatencyDurationCount: 5,
          maxLiveSyncPlaybackRate: 1.15,
          lowLatencyMode: true,
          backBufferLength: 10,
          // The first piece is asked for while the player is still being set up.
          startFragPrefetch: true,
          // The picture starts while the first piece is still arriving.
          progressive: true,
          // With several pictures on offer, start on the best the line can take, not the smallest.
          abrEwmaDefaultEstimate: estimateBandwidth() * 1_000_000,
        });
        hlsRef.current = hls;
        const sync = () =>
          setLevels({
            list: hls.levels.map((l) => l.height),
            current: hls.autoLevelEnabled ? -1 : hls.currentLevel,
          });
        hls.on(Hls.Events.MANIFEST_PARSED, sync);
        hls.on(Hls.Events.LEVEL_SWITCHED, sync);
        let network = 0;
        let media = 0;
        hls.on(Hls.Events.FRAG_LOADED, () => {
          network = 0;
        });
        hls.on(Hls.Events.ERROR, (_e, d) => {
          if (!d.fatal) return;
          if (d.type === Hls.ErrorTypes.MEDIA_ERROR && media++ < 2) hls.recoverMediaError();
          // Only one that was playing: a source that never opened is not waited on.
          else if (d.type === Hls.ErrorTypes.NETWORK_ERROR && hls.levels.length && network++ < 2)
            hls.startLoad();
          else next();
        });
        hls.loadSource(current.href);
        hls.attachMedia(el);
        void el.play().catch(() => {});
      });
    return () => {
      cancelled = true;
      clearTimeout(timer);
      clearTimeout(stuck.current);
      el.removeEventListener('loadeddata', ready);
      el.removeEventListener('error', next);
      hlsRef.current?.destroy();
      hlsRef.current = null;
      setLevels({ list: [], current: -1 });
      el.removeAttribute('src');
      el.load();
    };
  }, [current, lang, native]);

  const togglePlay = useCallback(() => {
    if (native) return playing ? native.pause() : native.play();
    const el = video.current;
    if (!el) return;
    if (el.paused) void el.play().catch(() => {});
    else el.pause();
  }, [native, playing]);
  const toggleMute = useCallback(() => {
    if (video.current) video.current.muted = !video.current.muted;
  }, []);
  const toggleFullscreen = useCallback(() => {
    const el = video.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    else if (!document.fullscreenEnabled) el?.webkitEnterFullscreen?.();
    else void goFullscreen(container.current, window.matchMedia?.('(pointer: coarse)').matches);
  }, []);
  const togglePip = () => {
    if (document.pictureInPictureElement) void document.exitPictureInPicture().catch(() => {});
    else void video.current?.requestPictureInPicture().catch(() => {});
  };
  /** Back to what is happening now, after a pause or a stall. */
  const toLive = () => {
    const el = video.current;
    const edge =
      hlsRef.current?.liveSyncPosition ??
      (el?.seekable.length ? el.seekable.end(el.seekable.length - 1) : null);
    if (el && edge !== null) el.currentTime = edge;
    void el?.play().catch(() => {});
  };

  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    };
  }, []);

  useEffect(() => {
    if (tv) return;
    const onKey = (e: KeyboardEvent) => {
      // What is written in the chat is not a shortcut.
      if (e.target instanceof HTMLInputElement && e.target.type !== 'range') return;
      // In full screen, Escape only leaves it.
      if (e.key === 'Escape') return document.fullscreenElement ? undefined : onClose();
      if (e.key === 'f') toggleFullscreen();
      else if (e.key === 'm') toggleMute();
      else if (e.key === ' ' || e.key === 'k') {
        e.preventDefault();
        togglePlay();
      } else return;
      poke();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tv, onClose, toggleFullscreen, toggleMute, togglePlay, poke]);

  // The remote: heard before the television's screen behind, which must not move meanwhile.
  const onRemote = useEffectEvent((e: KeyboardEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (['Escape', 'Backspace'].includes(e.key)) return onClose();
    if (e.key === 'Enter' || e.key === ' ') return over || nothing ? onClose() : togglePlay();
    // The channel keys of a remote and up/down: the next channel, or the one before.
    if (onZap) {
      if (['ArrowUp', 'ChannelUp', 'PageUp'].includes(e.key)) return onZap(1);
      if (['ArrowDown', 'ChannelDown', 'PageDown'].includes(e.key)) return onZap(-1);
    }
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    chosen.current = true;
    if (step && sources.length > 1) setAt((i) => (i + step + sources.length) % sources.length);
    poke();
  });
  const onBack = useEffectEvent(onClose);
  useEffect(() => {
    if (!tv) return;
    const before = window.cpKey;
    window.cpKey = (key) => {
      if (key === 'back') onBack();
      else if (key === 'play') togglePlay();
      return true;
    };
    const hear = (e: KeyboardEvent) => onRemote(e);
    window.addEventListener('keydown', hear, true);
    return () => {
      window.removeEventListener('keydown', hear, true);
      window.cpKey = before;
    };
  }, [tv, togglePlay]);

  const setQuality = (level: number) => {
    if (!hlsRef.current) return;
    hlsRef.current.currentLevel = level;
    setLevels((l) => ({ ...l, current: level }));
  };

  const retry = () => {
    setGaveUp(false);
    setInPage(false);
    setAt(0);
    setFinished(false);
    setStartedFor(null);
    onRetry();
  };

  /** The viewer asked: the automatic attempts start over. */
  const retryNow = () => {
    setTries(0);
    retry();
  };
  const askAgain = useEffectEvent(() => {
    setTries((n) => n + 1);
    retry();
  });
  useEffect(() => {
    if (!dead || tries >= RETRIES.length) return;
    const timer = setTimeout(askAgain, RETRIES[tries]);
    return () => clearTimeout(timer);
  }, [dead, tries]);

  /**
   * A notice where the channel was. Right at the start it is that source's own: it is left out.
   * After it played a good while, the link most likely ran out: new ones are asked for.
   */
  const onNotice = useEffectEvent((source: AddonStream) => {
    if (Date.now() - shownAt.current > NOTICE_AFTER_MS) return retryNow();
    markSlated(source);
    setAt((i) => i + 1);
  });
  // A source that shows a notice instead of the channel: dark and still, second after second.
  useEffect(() => {
    const el = video.current;
    if (!el || !started || native || !current) return;
    const canvas = document.createElement('canvas');
    canvas.width = 32;
    canvas.height = 18;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    let before: Uint8ClampedArray | null = null;
    let still = 0;
    const timer = setInterval(() => {
      if (el.paused || el.readyState < 3) {
        still = 0;
        return;
      }
      let px: Uint8ClampedArray;
      try {
        ctx.drawImage(el, 0, 0, 32, 18);
        px = ctx.getImageData(0, 0, 32, 18).data;
      } catch {
        // A picture the page may not read (Safari's own player): no way to look.
        return clearInterval(timer);
      }
      // Most of the picture near black, and what little there is (the text) not moving.
      let darkPixels = 0;
      let moved = 0;
      for (let i = 0; i < px.length; i += 4) {
        if ((px[i]! + px[i + 1]! + px[i + 2]!) / 3 < 35) darkPixels++;
        if (before)
          moved +=
            (Math.abs(px[i]! - before[i]!) +
              Math.abs(px[i + 1]! - before[i + 1]!) +
              Math.abs(px[i + 2]! - before[i + 2]!)) /
            3;
      }
      const n = px.length / 4;
      const dark = darkPixels / n > 0.85;
      const steady = before !== null && moved / n < 3;
      before = px;
      still = dark && steady ? still + 1 : 0;
      if (still >= NOTICE_S) {
        clearInterval(timer);
        onNotice(current);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [started, native, current]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className={`fixed inset-0 z-[100] overflow-y-auto ${native && current ? '' : 'bg-bg'}`}
    >
      <div
        className={
          tv
            ? 'flex h-dvh'
            : 'mx-auto flex max-w-[110rem] flex-col gap-4 p-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:p-5 lg:h-dvh lg:flex-row'
        }
      >
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <div className={tv ? 'hidden' : 'flex items-center gap-3'}>
            <button
              type="button"
              onClick={onClose}
              aria-label={t('player.back')}
              title={t('player.back')}
              className="cp-glass-light grid size-11 shrink-0 place-items-center rounded-full transition-[scale] duration-200 hover:scale-105 active:scale-95"
            >
              <Icon name="back" className="size-6" />
            </button>
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-lg leading-tight font-semibold tracking-[-0.02em] sm:text-2xl">
                {title}
              </h2>
              {!over && (
                <p className="mt-1 flex items-center gap-2 text-xs font-semibold text-white/60">
                  <span className="flex items-center gap-1.5 rounded-full bg-red-600 px-2 py-0.5 font-bold text-white uppercase">
                    <span aria-hidden className="size-1.5 animate-pulse rounded-full bg-white" />
                    {t('sports.live')}
                  </span>
                  {current && started && <span className="tabular-nums">{quality(current)}</span>}
                </p>
              )}
            </div>
            {!noChat && (
              <button
                type="button"
                onClick={() => setChat((c) => !c)}
                aria-pressed={chat}
                className="cp-glass-light hidden h-11 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-semibold transition-[scale] duration-200 hover:scale-105 active:scale-95 lg:flex"
              >
                <Icon name="chat" className="size-5" />
                {t(chat ? 'sports.hideChat' : 'sports.showChat')}
              </button>
            )}
          </div>
          <div
            ref={container}
            onMouseMove={poke}
            onTouchStart={poke}
            className={`relative touch-manipulation overflow-hidden text-white select-none ${native && current ? '' : 'bg-black'} ${
              fullscreen || tv
                ? 'size-full'
                : 'aspect-video w-full rounded-2xl sm:rounded-3xl lg:aspect-auto lg:min-h-0 lg:flex-1'
            } ${showControls ? '' : 'cursor-none'}`}
          >
            <video
              ref={video}
              playsInline
              autoPlay
              className="absolute inset-0 size-full object-contain"
              onClick={() => (menu ? setMenu(false) : togglePlay())}
              onDoubleClick={toggleFullscreen}
              onPlaying={() => {
                if (pausedAt.current && Date.now() - pausedAt.current > 3000) toLive();
                pausedAt.current = null;
                clearTimeout(stuck.current);
                setPlaying(true);
                poke();
              }}
              onPause={() => {
                pausedAt.current = Date.now();
                clearTimeout(stuck.current);
                setPlaying(false);
              }}
              onEnded={() => setFinished(true)}
              onWaiting={onStall}
              onVolumeChange={() => {
                const el = video.current;
                if (!el) return;
                setSound({ volume: el.volume, muted: el.muted });
                savePrefs({ ...loadPrefs(lang), volume: el.volume, muted: el.muted });
              }}
            />

            {(loading || recovering || (current && !started)) && (
              <div className="pointer-events-none absolute inset-0 grid place-items-center">
                {poster && (
                  <img
                    src={poster}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 size-full object-contain p-[12%] opacity-30"
                  />
                )}
                <div role="status" className="relative flex flex-col items-center gap-3">
                  <div aria-hidden className="h-0.5 w-72 overflow-hidden rounded-full bg-white/15">
                    <div className="cp-bar bg-accent h-full w-2/5 rounded-full" />
                  </div>
                  <p className="text-sm text-white/65">
                    {t(
                      recovering
                        ? 'player.reconnecting'
                        : loading
                          ? 'player.findingSource'
                          : 'player.starting',
                    )}
                  </p>
                </div>
              </div>
            )}

            {over && (
              <div className="bg-bg absolute inset-0 grid animate-[cp-appear_.4s_ease-out] place-items-center overflow-hidden">
                {poster && (
                  <img
                    src={poster}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 size-full object-contain p-[12%] opacity-20"
                  />
                )}
                <div
                  role="status"
                  className="relative flex flex-col items-center gap-2 p-4 text-center"
                >
                  <PotatoLogo className="size-14 sm:size-20" />
                  <p className="text-xl font-semibold tracking-[-0.02em] sm:text-3xl">
                    {t('sports.ended')}
                  </p>
                  <p className="max-w-md truncate text-sm text-white/70">{title}</p>
                  <div className="mt-2 flex flex-wrap justify-center gap-2">
                    <button
                      type="button"
                      onClick={onClose}
                      className="bg-accent text-bg hover:bg-accent-strong h-10 rounded-full px-5 text-sm font-bold"
                    >
                      {t('sports.backToSports')}
                    </button>
                    <button
                      type="button"
                      onClick={retryNow}
                      className="h-10 rounded-full bg-white/10 px-5 text-sm font-semibold hover:bg-white/20"
                    >
                      {t('common.retry')}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {nothing && (
              <div className="bg-bg absolute inset-0 grid animate-[cp-appear_.4s_ease-out] place-items-center overflow-hidden">
                {poster && (
                  <img
                    src={poster}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 size-full object-contain p-[12%] opacity-20"
                  />
                )}
                <div
                  role="alert"
                  className="relative flex max-w-md flex-col items-center gap-2 p-5 text-center"
                >
                  <PotatoLogo className="size-14 sm:size-20" />
                  <p className="text-xl font-semibold tracking-[-0.02em] sm:text-2xl">
                    {t('player.unavailable')}
                  </p>
                  <p className="text-sm text-white/70">{t('player.unavailableHint')}</p>
                  <div className="mt-2 flex flex-wrap justify-center gap-2">
                    <button
                      type="button"
                      onClick={retryNow}
                      className="bg-accent text-bg hover:bg-accent-strong h-10 rounded-full px-5 text-sm font-bold"
                    >
                      {t('common.retry')}
                    </button>
                    <button
                      type="button"
                      onClick={onClose}
                      className="h-10 rounded-full bg-white/10 px-5 text-sm font-semibold hover:bg-white/20"
                    >
                      {t('player.back')}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {(fullscreen || tv) && (
              <p
                className={`pointer-events-none absolute inset-x-0 top-0 z-[71] truncate bg-gradient-to-b from-black/70 to-transparent px-10 pt-7 pb-16 text-lg font-semibold transition-opacity duration-300 ${
                  showControls ? 'opacity-100' : 'opacity-0'
                }`}
              >
                {title}
              </p>
            )}

            {started && !tv && (
              <PcControls
                show={showControls}
                playing={playing}
                time={0}
                duration={0}
                buffered={0}
                volume={sound.volume}
                muted={sound.muted}
                onPlay={togglePlay}
                onSeek={() => {}}
                onVolume={(v) => {
                  const el = video.current;
                  if (!el) return;
                  el.volume = v;
                  el.muted = v === 0;
                }}
                onMute={toggleMute}
                live={{ label: t('sports.live'), onClick: toLive }}
              >
                <PcButton
                  icon="settings"
                  label={t('player.settings')}
                  on={menu}
                  onClick={() => setMenu((m) => !m)}
                />
                {document.pictureInPictureEnabled && (
                  <PcButton icon="pip" label={t('player.pip')} onClick={togglePip} />
                )}
                {(document.fullscreenEnabled ||
                  'webkitEnterFullscreen' in HTMLVideoElement.prototype) && (
                  <PcButton
                    icon={fullscreen ? 'exitFullscreen' : 'fullscreen'}
                    label={t('player.fullscreen')}
                    onClick={toggleFullscreen}
                  />
                )}
              </PcControls>
            )}

            {menu && started && (
              <div className="cp-glass absolute right-4 bottom-28 z-[72] max-h-[calc(100%-6rem)] w-72 max-w-[calc(100%-2rem)] overflow-y-auto rounded-3xl p-2 sm:right-10">
                <p className="px-3 py-1 text-xs font-semibold text-white/50 uppercase">
                  {t('sports.sources')}
                </p>
                {sources.map((s, i) => (
                  <Choice
                    key={s.href}
                    on={i === at}
                    onClick={() => {
                      chosen.current = true;
                      setAt(i);
                    }}
                  >
                    {t('sports.source', { n: i + 1 })} · {quality(s)}
                  </Choice>
                ))}
                {levels.list.length > 1 && (
                  <>
                    <p className="px-3 pt-3 pb-1 text-xs font-semibold text-white/50 uppercase">
                      {t('sports.quality')}
                    </p>
                    {[-1, ...levels.list.map((_, i) => i).reverse()].map((i) => (
                      <Choice key={i} on={levels.current === i} onClick={() => setQuality(i)}>
                        {i < 0 ? t('player.auto') : `${levels.list[i] || i + 1}p`}
                      </Choice>
                    ))}
                  </>
                )}
              </div>
            )}
          </div>
        </div>
        {!tv && !noChat && <LiveRoom room={title} hidden={!chat} />}
      </div>
    </div>
  );
}

function Choice({
  on,
  onClick,
  children,
}: {
  on: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={`block w-full truncate rounded-xl px-3 py-2 text-left text-sm hover:bg-white/10 ${on ? 'text-accent font-semibold' : ''}`}
    >
      {children}
    </button>
  );
}
