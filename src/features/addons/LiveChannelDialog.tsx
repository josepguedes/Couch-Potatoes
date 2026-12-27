import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { goFullscreen } from '@/features/player/mobile';
import { Spinner } from '@/components/ui/Spinner';
import { useI18n } from '@/i18n/i18n';
import type { Addon } from '@/lib/database.types';
import { checkServer, getServerUrl } from './streamingServer';
import { addonGet, parseStreams, resourceUrl } from './stremio';

type State = 'loading' | 'playing' | 'noStream' | 'noServer' | 'failed';

/** A live TV channel: the addon's stream goes through our server, which turns it into HLS. */
export function LiveChannelDialog({
  addon,
  channel,
  href,
  headers,
  onClose,
}: {
  /** The addon that serves the channel; without it `href` is the stream itself. */
  addon?: Addon;
  channel: { id: string; name: string };
  href?: string;
  /** Headers the channel's server asks for: only our server can send them. */
  headers?: { userAgent?: string; referer?: string };
  onClose: () => void;
}) {
  const { t } = useI18n();
  const video = useRef<HTMLVideoElement>(null);
  const screen = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<State>('loading');
  const [detail, setDetail] = useState('');

  useEffect(() => {
    const ctrl = new AbortController();
    let hls: { destroy: () => void } | null = null;
    let startTimer: number | undefined;
    const fail = (s: State, why = '') => {
      if (ctrl.signal.aborted) return;
      setState(s);
      if (why) setDetail(why);
    };
    void (async () => {
      try {
        let source = href ?? null;
        if (!source && addon) {
          const data = await addonGet(
            resourceUrl(addon.manifest_url, 'stream', 'tv', channel.id),
            ctrl.signal,
            30_000,
          );
          // "No streams are live" comes back as a video; a real channel is a live stream.
          source =
            parseStreams(data).find(
              (s) => s.kind === 'direct' && !/no_streams_live|exceptions\//.test(s.href),
            )?.href ?? null;
        }
        if (!source) return fail('noStream');
        const el = video.current;
        if (!el || ctrl.signal.aborted) return;
        // An https HLS channel plays as it is; anything else (MPEG-TS, http) goes through our
        // server, which also takes over when the direct way fails.
        const server = getServerUrl();
        const serverUp = checkServer(server);
        const extra = [
          headers?.userAgent && `&ua=${encodeURIComponent(headers.userAgent)}`,
          headers?.referer && `&referer=${encodeURIComponent(headers.referer)}`,
        ]
          .filter(Boolean)
          .join('');
        const viaServer = `${server.replace(/\/+$/, '')}/live/master.m3u8?src=${encodeURIComponent(source)}${extra}`;
        const direct = !extra && /^https:\/\/[^?#]*\.m3u8(\?|#|$)/i.test(source) ? source : null;
        el.onplaying = () => {
          window.clearTimeout(startTimer);
          setState('playing');
        };
        const play = async (src: string, fallback: string | null): Promise<void> => {
          const giveUp = async (why: string) => {
            window.clearTimeout(startTimer);
            if (ctrl.signal.aborted) return;
            if (fallback && (await serverUp)) void play(fallback, null);
            else fail((await serverUp) ? 'failed' : 'noServer', why);
          };
          if (src === viaServer && !(await serverUp)) {
            fail('noServer');
            return;
          }
          // A source that shows nothing in 15 s is given up on (the server takes over).
          window.clearTimeout(startTimer);
          startTimer = window.setTimeout(() => void giveUp('no picture'), 15_000);
          if (el.canPlayType('application/vnd.apple.mpegurl')) {
            el.src = src;
            el.onerror = () => void giveUp(el.error?.message || 'video error');
            void el.play().catch(() => undefined);
            return;
          }
          const { default: Hls } = await import('hls.js');
          if (!Hls.isSupported() || ctrl.signal.aborted) {
            fail('failed');
            return;
          }
          hls?.destroy();
          const h = new Hls({
            manifestLoadingMaxRetry: 1,
            levelLoadingMaxRetry: 1,
            fragLoadingMaxRetry: 2,
            manifestLoadingTimeOut: 8000,
            liveSyncDurationCount: 3,
            enableWorker: true,
            // Start at the best picture the line can take, not the lowest.
            abrEwmaDefaultEstimate: 10_000_000,
            capLevelToPlayerSize: false,
          });
          hls = h;
          h.on(Hls.Events.ERROR, (_e, d) => {
            if (d.fatal) void giveUp(`${d.type}: ${d.details}`);
          });
          // Start at the best picture, not the lowest.
          h.on(Hls.Events.MANIFEST_PARSED, () => {
            h.startLevel = h.levels.length - 1;
          });
          h.loadSource(src);
          h.attachMedia(el);
          void el.play().catch(() => undefined);
        };
        await play(direct ?? viaServer, direct ? viaServer : null);
      } catch {
        fail('failed');
      }
    })();
    return () => {
      window.clearTimeout(startTimer);
      ctrl.abort();
      hls?.destroy();
    };
  }, [addon, channel.id, href, headers?.userAgent, headers?.referer]);

  const close = useEffectEvent(() => onClose());

  // Opens in full screen (this runs right after the click, which browsers require); leaving
  // full screen, or Escape, closes the channel.
  useEffect(() => {
    const el = screen.current;
    let entered = false;
    void goFullscreen(el, window.matchMedia?.('(pointer: coarse)').matches).then(() => {
      entered = document.fullscreenElement === el;
    });
    const left = () => {
      if (entered && !document.fullscreenElement) close();
    };
    const key = (e: KeyboardEvent) => e.key === 'Escape' && close();
    document.addEventListener('fullscreenchange', left);
    document.addEventListener('keydown', key);
    document.documentElement.classList.add('cp-playing');
    return () => {
      document.removeEventListener('fullscreenchange', left);
      document.removeEventListener('keydown', key);
      document.documentElement.classList.remove('cp-playing');
      if (document.fullscreenElement === el) void document.exitFullscreen().catch(() => undefined);
    };
  }, []);

  const message =
    state === 'noStream'
      ? t('live.noStream')
      : state === 'noServer'
        ? t('live.noServer')
        : state === 'failed'
          ? t('live.failed')
          : null;

  return createPortal(
    <div
      ref={screen}
      role="dialog"
      aria-label={channel.name}
      className="fixed inset-0 z-[100] grid place-items-center bg-black text-white"
    >
      <video ref={video} controls autoPlay playsInline className="size-full object-contain" />
      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-3 bg-gradient-to-b from-black/70 to-transparent p-4">
        <div>
          <p className="text-xs text-white/70">{t('live.channel')}</p>
          <h2 className="text-lg font-semibold">{channel.name}</h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('common.close')}
          className="pointer-events-auto grid size-11 place-items-center rounded-full bg-white/15 text-xl hover:bg-white/25"
        >
          ✕
        </button>
      </div>
      {state !== 'playing' && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center p-6 text-center text-sm">
          {message ? (
            <span>
              {message}
              {detail && <span className="mt-1 block text-xs text-white/50">{detail}</span>}
            </span>
          ) : (
            <span className="flex items-center gap-2">
              <Spinner /> {t('live.loading')}
            </span>
          )}
        </div>
      )}
    </div>,
    document.body,
  );
}
