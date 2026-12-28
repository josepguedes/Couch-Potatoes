import { useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { TitleArt } from '@/features/catalogue/TitleArt';
import { formatTime } from '@/features/library/progress';
import { useI18n } from '@/i18n/i18n';
import type { MediaKind } from '@/lib/tmdb/types';
import { Icon, type IconName } from './icons';

/** A button of the player on a computer. */
export function PcButton({
  icon,
  label,
  onClick,
  on,
  spinning,
  main,
}: {
  icon: IconName;
  label: string;
  onClick: () => void;
  /** Its panel is open, or what it does is in use. */
  on?: boolean;
  spinning?: boolean;
  /** Play: a little larger and always bright. */
  main?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`grid size-11 shrink-0 place-items-center rounded-full transition-[background-color,color,scale] duration-200 hover:bg-white/15 active:scale-90 ${
        on || main ? 'text-white' : 'text-white/75 hover:text-white'
      }`}
    >
      <span className="relative grid place-items-center">
        <Icon
          name={icon}
          className={`${main ? 'size-7' : 'size-6'} ${spinning ? 'animate-spin' : ''}`}
        />
        {on && (
          <span aria-hidden className="bg-accent absolute -bottom-2 h-0.5 w-3.5 rounded-full" />
        )}
      </span>
    </button>
  );
}

/** While a film opens: its scene and its name, as on its page, and a thin line of light. */
export function PcLoading({
  show,
  kind,
  id,
  title,
  subtitle,
  backdrop,
  status,
  stats,
}: {
  show: boolean;
  kind: MediaKind;
  id: number;
  title: string;
  subtitle: string | null;
  backdrop: string | null | undefined;
  status: string | null;
  stats: string | null;
}) {
  return (
    <div
      aria-hidden={!show}
      className={`bg-bg absolute inset-0 z-[70] overflow-hidden transition-[opacity,visibility] duration-500 ${
        show ? 'opacity-100' : 'invisible opacity-0'
      }`}
    >
      {backdrop && (
        <img
          src={backdrop}
          alt=""
          className="absolute inset-0 size-full animate-[cp-glow-in_.6s_ease-out] object-cover object-[center_20%]"
        />
      )}
      <div className="from-bg via-bg/55 absolute inset-0 bg-gradient-to-t to-transparent" />
      <div className="from-bg/80 absolute inset-0 bg-gradient-to-r to-transparent to-60%" />
      <div className="absolute bottom-0 left-0 flex w-full max-w-2xl flex-col gap-5 px-10 pb-14">
        <TitleArt kind={kind} id={id} name={title} />
        {subtitle && <p className="text-lg font-medium text-white/85">{subtitle}</p>}
        <div role="status" className="mt-2 flex flex-col gap-3">
          <div aria-hidden className="h-0.5 w-72 overflow-hidden rounded-full bg-white/15">
            <div className="cp-bar bg-accent h-full w-2/5 rounded-full" />
          </div>
          <p className="h-5 text-sm text-white/65">
            {status}
            {stats && <span className="tabular-nums"> · {stats}</span>}
          </p>
        </div>
      </div>
    </div>
  );
}

/** Where the film is: click or drag to go elsewhere, with the time under the pointer. */
function Timeline({
  time,
  duration,
  buffered,
  onSeek,
}: {
  time: number;
  duration: number;
  buffered: number;
  onSeek: (to: number) => void;
}) {
  const { t } = useI18n();
  const line = useRef<HTMLDivElement>(null);
  const [over, setOver] = useState<number | null>(null);
  /** Being dragged: the film only goes there once let go. */
  const [drag, setDrag] = useState<number | null>(null);
  const at = (e: PointerEvent) => {
    const r = line.current!.getBoundingClientRect();
    return Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * duration;
  };
  const shown = drag ?? time;
  const pct = (v: number) => `${duration ? Math.min(100, (v / duration) * 100) : 0}%`;
  const tip = drag ?? over;
  return (
    <div className="flex items-center gap-4 text-sm font-medium tabular-nums">
      <span className="min-w-12">{formatTime(shown)}</span>
      <div
        ref={line}
        role="slider"
        tabIndex={0}
        aria-label={t('player.seek')}
        aria-valuemin={0}
        aria-valuemax={Math.round(duration)}
        aria-valuenow={Math.round(shown)}
        aria-valuetext={formatTime(shown)}
        onPointerDown={(e) => {
          if (!duration || e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          setDrag(at(e));
        }}
        onPointerMove={(e) => {
          if (!duration) return;
          setOver(at(e));
          if (drag !== null) setDrag(at(e));
        }}
        onPointerUp={(e) => {
          if (drag === null) return;
          onSeek(at(e));
          setDrag(null);
        }}
        onPointerCancel={() => setDrag(null)}
        onPointerLeave={() => setOver(null)}
        className="group relative flex h-6 flex-1 cursor-pointer touch-none items-center rounded-full focus:outline-none"
      >
        <div className="relative h-1 w-full overflow-hidden rounded-full bg-white/20 transition-[height] duration-200 group-hover:h-1.5 group-focus-visible:h-1.5">
          <div className="absolute inset-y-0 left-0 bg-white/25" style={{ width: pct(buffered) }} />
          {over !== null && drag === null && (
            <div className="absolute inset-y-0 left-0 bg-white/25" style={{ width: pct(over) }} />
          )}
          <div className="bg-accent absolute inset-y-0 left-0" style={{ width: pct(shown) }} />
        </div>
        <span
          aria-hidden
          style={{ left: pct(shown) }}
          className={`absolute size-4 -translate-x-1/2 rounded-full bg-white shadow-lg transition-[scale] duration-200 group-hover:scale-100 group-focus-visible:scale-100 ${
            drag !== null ? 'scale-110' : 'scale-0'
          }`}
        />
        {tip !== null && (
          <span
            aria-hidden
            style={{ left: pct(tip) }}
            className="cp-glass-light pointer-events-none absolute bottom-7 -translate-x-1/2 rounded-full px-3 py-1 text-sm font-semibold"
          >
            {formatTime(tip)}
          </span>
        )}
      </div>
      <span className="min-w-12 text-right text-white/65">
        {duration ? `-${formatTime(Math.max(0, duration - shown))}` : ''}
      </span>
    </div>
  );
}

function Volume({
  volume,
  muted,
  onVolume,
  onMute,
}: {
  volume: number;
  muted: boolean;
  onVolume: (v: number) => void;
  onMute: () => void;
}) {
  const { t } = useI18n();
  const level = muted ? 0 : volume;
  return (
    <div className="flex items-center gap-1">
      <PcButton icon={level === 0 ? 'mute' : 'volume'} label={t('player.mute')} onClick={onMute} />
      <div className="relative flex h-6 w-24 items-center">
        <div className="relative h-1 w-full overflow-hidden rounded-full bg-white/20">
          <div
            className="absolute inset-y-0 left-0 rounded-full bg-white"
            style={{ width: `${level * 100}%` }}
          />
        </div>
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={level}
          onChange={(e) => onVolume(Number(e.target.value))}
          aria-label={t('player.volume')}
          className="absolute inset-0 size-full cursor-pointer opacity-0"
        />
      </div>
    </div>
  );
}

/** The bottom of the player on a computer: the film's line, play and sound on the left, the rest on the right. */
export function PcControls({
  show,
  playing,
  time,
  duration,
  buffered,
  volume,
  muted,
  onPlay,
  onSeek,
  onVolume,
  onMute,
  onNext,
  live,
  children,
}: {
  show: boolean;
  playing: boolean;
  time: number;
  duration: number;
  buffered: number;
  volume: number;
  muted: boolean;
  onPlay: () => void;
  onSeek: (to: number) => void;
  onVolume: (v: number) => void;
  onMute: () => void;
  onNext?: () => void;
  /** Something live: no line to move along, only the way back to what is happening now. */
  live?: { label: string; onClick: () => void };
  /** Episodes, subtitles, settings… on the right. */
  children: ReactNode;
}) {
  const { t } = useI18n();
  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className={`absolute inset-x-0 bottom-0 z-[57] flex flex-col gap-2 bg-gradient-to-t to-transparent transition-[opacity,visibility] duration-300 ${
        live ? 'from-black/95 via-black/70' : 'from-black/85 via-black/45'
      } ${
        // A live video may sit in a small box on a phone: less room around the buttons there.
        live ? 'px-4 pt-6 pb-2 sm:px-10 sm:pt-24 sm:pb-6' : 'px-10 pt-24 pb-6'
      } ${show ? 'opacity-100' : 'invisible opacity-0'}`}
    >
      {live ? (
        <button
          type="button"
          onClick={live.onClick}
          className="flex items-center gap-2 self-start rounded-full bg-black/60 px-3 py-1 text-sm font-semibold hover:bg-black/80"
        >
          <span aria-hidden className="size-2 animate-pulse rounded-full bg-red-500" />
          {live.label}
        </button>
      ) : (
        <Timeline time={time} duration={duration} buffered={buffered} onSeek={onSeek} />
      )}
      <div className="flex items-center justify-between gap-4">
        <div className="-ml-2.5 flex items-center gap-1">
          <PcButton
            icon={playing ? 'pause' : 'play'}
            label={t(playing ? 'player.pause' : 'player.play')}
            onClick={onPlay}
            main
          />
          {/* A phone has its own volume buttons. */}
          <div className={live ? 'pointer-coarse:hidden' : 'contents'}>
            <Volume volume={volume} muted={muted} onVolume={onVolume} onMute={onMute} />
          </div>
        </div>
        <div className="-mr-2.5 flex items-center gap-1">
          {onNext && <PcButton icon="next" label={t('player.nextEpisode')} onClick={onNext} />}
          {children}
        </div>
      </div>
    </div>
  );
}
