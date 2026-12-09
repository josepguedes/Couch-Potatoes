import { episodeLabel, formatTime } from '@/features/library/progress';
import { Countdown } from '@/features/upcoming/Countdown';
import { formatRelease } from '@/features/upcoming/release';
import { useI18n } from '@/i18n/i18n';
import type { MediaKind, MovieDetails, TvDetails } from '@/lib/tmdb/types';
import { heroButton } from '@/components/ui/heroButton';
import { Icon } from './icons';
import { usePlayTitle } from './usePlayTitle';

/** "▶ Ver" / "▶ Continuar S1 E3 · 23:10" + "Desde o início". */
export function PlayButton({
  details,
  kind,
  label,
}: {
  details: MovieDetails | TvDetails;
  kind: MediaKind;
  /** Replaces "Watch" (not "Continue", which says where you stopped). */
  label?: string;
}) {
  const { t, lang } = useI18n();
  const { canPlay, target, resumeAt, start, warm, releaseDate, unreleased } = usePlayTitle(
    details,
    kind,
  );

  // Coming soon: nothing plays before release day, even if an addon lists a "source" for it
  // (those are fakes). Anything already out keeps its Play button, even if sources are slow.
  if (unreleased) {
    return (
      <div
        title={t('comingSoon.locked')}
        className="border-accent flex w-full flex-col gap-3 border-l-2 py-1 pl-4 sm:w-auto"
      >
        {releaseDate && (
          <>
            <p className="text-accent text-xs font-bold tracking-[0.2em] uppercase">
              {t('comingSoon.releases', { date: formatRelease(releaseDate, lang) })}
            </p>
            <Countdown date={releaseDate} tiles />
          </>
        )}
        <p className="text-muted text-xs">{t('comingSoon.locked')}</p>
      </div>
    );
  }
  if (!canPlay) return null;

  const ep = target ? episodeLabel(target) : '';
  const main = resumeAt ? t('play.continue') : (label ?? t('play.watch'));
  const sub = [ep, resumeAt ? formatTime(resumeAt) : ''].filter(Boolean).join(' · ');

  return (
    <>
      <button
        type="button"
        onClick={() => start(target, resumeAt)}
        onPointerEnter={warm}
        onFocus={warm}
        onTouchStart={warm}
        className={`${heroButton.primary} col-span-2 sm:col-auto`}
      >
        <Icon name="play" className="size-6" />
        <span className="flex flex-col text-left leading-tight">
          <span>{main}</span>
          {sub && <span className="text-xs font-semibold opacity-70">{sub}</span>}
        </span>
      </button>
      {resumeAt > 0 && (
        <button
          type="button"
          onClick={() => start(target, 0)}
          onPointerEnter={warm}
          className={`${heroButton.glass} col-span-2 sm:col-auto`}
        >
          <Icon name="restart" className="size-5" />
          {t('play.fromStart')}
        </button>
      )}
    </>
  );
}
