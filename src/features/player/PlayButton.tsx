import { episodeLabel, formatTime } from '@/features/library/progress';
import { Countdown } from '@/features/upcoming/Countdown';
import { formatRelease } from '@/features/upcoming/release';
import { useI18n } from '@/i18n/i18n';
import type { MediaKind, MovieDetails, TvDetails } from '@/lib/tmdb/types';
import { heroButton } from '@/components/ui/heroButton';
import { NameBelow } from '@/components/ui/NameBelow';
import { Icon } from './icons';
import { usePlayTitle } from './usePlayTitle';

/** "▶ Ver" / "▶ Continuar S1 E3 · 23:10" + "Desde o início". */
export function PlayButton({
  details,
  kind,
  label,
  restart = 'text',
}: {
  details: MovieDetails | TvDetails;
  kind: MediaKind;
  /** Replaces "Watch" (not "Continue", which says where you stopped). */
  label?: string;
  /** How "from the start" is offered next to "Continue". */
  restart?: 'text' | 'icon' | 'none';
}) {
  const { t, lang } = useI18n();
  const { canPlay, target, progress, resumeAt, start, warm, releaseDate, unreleased, unavailable } =
    usePlayTitle(details, kind);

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
  // No addon has it: said here instead of a Play that leads nowhere. Asked again on each visit.
  if (unavailable) {
    return (
      <p
        role="status"
        className="col-span-2 inline-flex h-12 items-center justify-center gap-2.5 rounded-full bg-white/10 px-6 text-[15px] font-semibold whitespace-nowrap text-white/75 backdrop-blur-md sm:col-auto"
      >
        <Icon name="info" className="size-5 shrink-0" />
        {/* In the middle of a series it is that episode that is missing. */}
        {progress && target ? `${episodeLabel(target)} · ` : ''}
        {t('play.unavailable')}
      </p>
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
      {resumeAt > 0 && restart === 'icon' && (
        <NameBelow name={t('play.fromStart')}>
          <button
            type="button"
            onClick={() => start(target, 0)}
            onPointerEnter={warm}
            aria-label={t('play.fromStart')}
            className={heroButton.round}
          >
            <Icon name="restart" className="size-6" />
          </button>
        </NameBelow>
      )}
      {resumeAt > 0 && restart === 'text' && (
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
