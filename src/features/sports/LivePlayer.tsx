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
import { bitrateOf } from './sports';

/** Stops for loading, within a minute, after which a lighter source is taken. */
const STALLS = 3;

/** A picture that stands still this long is given up on. */
const STUCK_MS = 25_000;

/** How long a source has to show a picture before the next one is tried. */
const START_MS = 9_000;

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
function Screen({ title, poster, finding, failed, playable, gone, tv, onRetry, onClose }: Props) {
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
  const sources = useMemo(
    () =>
      native || window.location.protocol !== 'https:'
        ? playable
        : playable.filter((s) => !s.href.startsWith('http:')),
    [playable, native],
  );
  // Waited on only while there is none to open.
  const loading = finding && at >= sources.length;
  const current = loading || finished ? undefined : sources[at];
  /** The links were already asked for again since a picture was last shown. */
  const refreshed = useRef(false);
  const stuck = useRef<ReturnType<typeof setTimeout>>(undefined);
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
  // Over: it ended, or it played and no source has it any more, or there is nothing left of it.
  const over = finished || (!loading && !current && gone);
  const nothing = !loading && !current && !over;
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
    refreshed.current = false;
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
    let timer = setTimeout(next, START_MS);
    const before = window.cpNative;
    window.cpNative = (s) => {
      if (s.event === 'error') {
        // After a long pause or stall the stream has moved on: once more from where it is now.
        if (player.begun && !player.again) {
          player.again = true;
          player.begun = false;
          clearTimeout(timer);
          timer = setTimeout(next, START_MS);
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
    const timer = setTimeout(next, START_MS);
    const ready = () => {
      refreshed.current = false;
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
          liveSyncDurationCount: 3,
          backBufferLength: 30,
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
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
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
    setInPage(false);
    setAt(0);
    setFinished(false);
    setStartedFor(null);
    onRetry();
  };

  // Live links expire: when every one has failed, they are asked for once more by themselves.
  const exhausted = !loading && !finished && !gone && sources.length > 0 && at >= sources.length;
  const askAgain = useEffectEvent(retry);
  useEffect(() => {
    if (!exhausted || refreshed.current) return;
    const timer = setTimeout(() => {
      refreshed.current = true;
      askAgain();
    }, 1500);
    return () => clearTimeout(timer);
  }, [exhausted]);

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
            <button
              type="button"
              onClick={() => setChat((c) => !c)}
              aria-pressed={chat}
              className="cp-glass-light hidden h-11 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-semibold transition-[scale] duration-200 hover:scale-105 active:scale-95 lg:flex"
            >
              <Icon name="chat" className="size-5" />
              {t(chat ? 'sports.hideChat' : 'sports.showChat')}
            </button>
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
                clearTimeout(stuck.current);
                setPlaying(true);
                poke();
              }}
              onPause={() => {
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

            {(loading || (current && !started)) && (
              <div className="pointer-events-none absolute inset-0 grid place-items-center">
                {poster && (
                  <img
                    src={poster}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 size-full object-contain opacity-30"
                  />
                )}
                <div role="status" className="relative flex flex-col items-center gap-3">
                  <div aria-hidden className="h-0.5 w-72 overflow-hidden rounded-full bg-white/15">
                    <div className="cp-bar bg-accent h-full w-2/5 rounded-full" />
                  </div>
                  <p className="text-sm text-white/65">
                    {t(loading ? 'player.findingSource' : 'player.starting')}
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
                    className="absolute inset-0 size-full scale-110 object-cover opacity-25 blur-xl"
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
                      onClick={retry}
                      className="h-10 rounded-full bg-white/10 px-5 text-sm font-semibold hover:bg-white/20"
                    >
                      {t('common.retry')}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {nothing && (
              <div className="absolute inset-0 overflow-y-auto">
                <div className="mx-auto flex min-h-full max-w-md flex-col items-center justify-center gap-3 p-5 text-center">
                  <p className="text-lg font-semibold">
                    {t(failed ? 'error.generic' : 'sports.noSource')}
                  </p>
                  <button
                    type="button"
                    onClick={retry}
                    className="rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-black hover:bg-white/90"
                  >
                    {t('common.retry')}
                  </button>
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
                  <Choice key={s.href} on={i === at} onClick={() => setAt(i)}>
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
        {!tv && <LiveRoom room={title} hidden={!chat} />}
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
