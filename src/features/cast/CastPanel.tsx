import { useState } from 'react';
import { formatTime } from '@/features/library/progress';
import { Icon, type IconName } from '@/features/player/icons';
import { useI18n } from '@/i18n/i18n';
import { CodeForm } from './CodeForm';
import { isConnected, tvControls, type TvView } from './tv';

/** Over the player: the code of the television to use, then the remote for what plays on it. */
export function CastPanel({
  tv,
  title,
  subtitle,
  onStop,
  onSubtitles,
  onNext,
  countdown,
  onlyTorrents,
}: {
  tv: TvView;
  title: string;
  subtitle: string | null;
  /** Back to watching here. */
  onStop: () => void;
  onSubtitles: () => void;
  onNext?: () => void;
  /** Seconds until the next episode starts by itself. */
  countdown: number | null;
  /** Nothing here is a link the television can open. */
  onlyTorrents: boolean;
}) {
  const { t } = useI18n();
  /** While a finger drags the bar, it shows where it would go. */
  const [drag, setDrag] = useState<number | null>(null);
  const at = drag ?? tv.time;
  const word =
    tv.phase === 'press'
      ? t('cast.press')
      : tv.phase === 'failed'
        ? t(onlyTorrents ? 'cast.onlyTorrents' : 'cast.failed')
        : tv.quiet
          ? t('cast.quiet')
          : tv.phase === 'playing'
            ? t('cast.playing')
            : t('cast.opening');

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="absolute inset-0 z-[75] grid place-items-center overflow-y-auto bg-neutral-950 p-6 text-white"
    >
      <div className="w-full max-w-md text-center">
        <Icon name="tv" className="text-accent mx-auto size-14" />
        {!isConnected(tv) ? (
          <CodeForm tv={tv} onCancel={onStop} />
        ) : (
          <>
            <p role="status" className="mt-3 text-sm text-white/70">
              {word}
            </p>
            <h2 className="mt-1 truncate text-2xl font-bold">{title}</h2>
            {subtitle && <p className="truncate text-white/70">{subtitle}</p>}
            {tv.phase !== 'failed' && (
              <>
                <input
                  type="range"
                  min={0}
                  max={tv.duration || 1}
                  step={1}
                  value={Math.min(at, tv.duration || 1)}
                  disabled={!tv.duration}
                  aria-label={t('player.seek')}
                  onChange={(e) => setDrag(Number(e.target.value))}
                  onPointerUp={() => {
                    if (drag !== null) tvControls.seek(drag);
                    setDrag(null);
                  }}
                  onKeyUp={() => {
                    if (drag !== null) tvControls.seek(drag);
                    setDrag(null);
                  }}
                  className="accent-accent mt-6 h-8 w-full"
                />
                <p className="flex justify-between text-sm text-white/70 tabular-nums">
                  <span>{formatTime(at)}</span>
                  <span>{formatTime(tv.duration)}</span>
                </p>
                <div className="mt-3 flex items-center justify-center gap-4">
                  <Round
                    icon="back10"
                    label={t('player.back10')}
                    onClick={() => tvControls.seek(tv.time - 10)}
                  />
                  <Round
                    main
                    icon={tv.paused ? 'play' : 'pause'}
                    label={t(tv.paused ? 'player.play' : 'player.pause')}
                    onClick={tvControls.toggle}
                  />
                  <Round
                    icon="fwd10"
                    label={t('player.fwd10')}
                    onClick={() => tvControls.seek(tv.time + 10)}
                  />
                </div>
              </>
            )}
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={onSubtitles}
                className="min-h-11 rounded-full bg-white/10 px-5 font-semibold hover:bg-white/20"
              >
                {t('player.tracks')}
              </button>
              {tv.phase === 'playing' && (
                <button
                  type="button"
                  onClick={tvControls.another}
                  className="min-h-11 rounded-full bg-white/10 px-5 font-semibold hover:bg-white/20"
                >
                  {t('cast.another')}
                </button>
              )}
              {onNext && (
                <button
                  type="button"
                  onClick={onNext}
                  className="min-h-11 rounded-full bg-white/10 px-5 font-semibold hover:bg-white/20"
                >
                  {countdown === null
                    ? t('player.nextEpisode')
                    : t('player.nextIn', { n: countdown })}
                </button>
              )}
              <button
                type="button"
                onClick={onStop}
                className="min-h-11 rounded-full bg-white px-5 font-semibold text-black"
              >
                {t('cast.stop')}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function Round({
  icon,
  label,
  onClick,
  main,
}: {
  icon: IconName;
  label: string;
  onClick: () => void;
  main?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={`grid place-items-center rounded-full active:scale-95 ${main ? 'size-18 bg-white text-black' : 'size-14 bg-white/10 hover:bg-white/20'}`}
    >
      <Icon name={icon} className={main ? 'size-9' : 'size-7'} />
    </button>
  );
}
