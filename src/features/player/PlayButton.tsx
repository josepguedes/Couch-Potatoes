import { episodeLabel, formatTime } from '@/features/library/progress';
import { useI18n } from '@/i18n/i18n';
import type { MediaKind, MovieDetails, TvDetails } from '@/lib/tmdb/types';
import { Icon } from './icons';
import { usePlayTitle } from './usePlayTitle';

/** "▶ Ver" / "▶ Continuar S1 E3 · 23:10" + "Desde o início". */
export function PlayButton({
  details,
  kind,
}: {
  details: MovieDetails | TvDetails;
  kind: MediaKind;
}) {
  const { t } = useI18n();
  const { canPlay, target, resumeAt, start, warm } = usePlayTitle(details, kind);
  if (!canPlay) return null;

  const ep = target ? ` ${episodeLabel(target)}` : '';
  const label = resumeAt
    ? `${t('play.continue')}${ep} · ${formatTime(resumeAt)}`
    : `${t('play.watch')}${ep}`;

  return (
    <>
      <button
        type="button"
        onClick={() => start(target, resumeAt)}
        onPointerEnter={warm}
        onFocus={warm}
        onTouchStart={warm}
        className="inline-flex min-h-12 items-center gap-2 rounded-lg bg-white px-6 text-base font-bold text-black shadow-lg transition-colors hover:bg-white/85"
      >
        <Icon name="play" className="size-6" />
        {label}
      </button>
      {resumeAt > 0 && (
        <button
          type="button"
          onClick={() => start(target, 0)}
          onPointerEnter={warm}
          className="inline-flex min-h-12 items-center gap-2 rounded-lg bg-white/15 px-5 font-semibold text-white backdrop-blur transition-colors hover:bg-white/25"
        >
          ↺ {t('play.fromStart')}
        </button>
      )}
    </>
  );
}
