import { LoadingImage } from '@/components/ui/LoadingImage';
import { useState } from 'react';
import { canResume, type EpisodeRef } from '@/features/library/progress';
import { Icon } from '@/features/player/icons';
import type { WatchProgress } from '@/lib/database.types';
import { Alert } from '@/components/ui/Alert';
import { Spinner } from '@/components/ui/Spinner';
import { useI18n } from '@/i18n/i18n';
import { useSeason } from '@/lib/tmdb/hooks';
import { tmdbImage } from '@/lib/tmdb/images';
import type { SeasonSummary } from '@/lib/tmdb/types';
import { formatRuntime } from './pick';

type Props = {
  tvId: number;
  seasons: SeasonSummary[];
  /** Present when an addon can stream this series. */
  onPlay?: (ep: EpisodeRef, startAt: number) => void;
  progress?: WatchProgress;
};

export function Seasons({ tvId, seasons, onPlay, progress }: Props) {
  const { t, lang } = useI18n();
  // Specials (season 0) last; start on season 1 if it exists.
  const ordered = [...seasons].sort(
    (a, b) => (a.season_number || 9999) - (b.season_number || 9999),
  );
  const [selected, setSelected] = useState<number | null>(
    progress?.season ??
      ordered.find((s) => s.season_number > 0)?.season_number ??
      ordered[0]?.season_number ??
      null,
  );
  const { data, isPending, isError } = useSeason(tvId, selected);
  const dateFmt = new Intl.DateTimeFormat(lang === 'pt' ? 'pt-PT' : 'en-GB', {
    dateStyle: 'medium',
  });

  if (!ordered.length) return null;

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold sm:text-xl">{t('details.episodes')}</h2>
        <select
          aria-label={t('details.season')}
          value={selected ?? ''}
          onChange={(e) => setSelected(Number(e.target.value))}
          className="border-border bg-surface focus:border-accent min-h-11 rounded-lg border px-3 text-sm focus:outline-none"
        >
          {ordered.map((s) => (
            <option key={s.id} value={s.season_number}>
              {s.name} · {t('details.episodeCount', { n: s.episode_count })}
            </option>
          ))}
        </select>
      </div>

      {isPending ? (
        <Spinner className="text-accent size-8" />
      ) : isError ? (
        <Alert tone="error">{t('error.generic')}</Alert>
      ) : (
        <ol className="flex flex-col gap-3">
          {data.episodes.map((ep) => {
            const still = tmdbImage(ep.still_path, 'w300');
            const isCurrent =
              progress?.season === ep.season_number && progress?.episode === ep.episode_number;
            const resume =
              isCurrent &&
              progress &&
              canResume(progress.position_seconds, progress.duration_seconds)
                ? progress
                : null;
            const ref = { season: ep.season_number, episode: ep.episode_number };
            return (
              <li
                key={ep.id}
                className={`bg-surface flex gap-4 rounded-xl border p-3 ${isCurrent ? 'border-accent/60' : 'border-border'}`}
              >
                <button
                  type="button"
                  disabled={!onPlay}
                  onClick={() => onPlay?.(ref, resume?.position_seconds ?? 0)}
                  aria-label={`${t('play.watch')} ${ep.episode_number}. ${ep.name}`}
                  className="group bg-surface-2 relative aspect-video w-32 shrink-0 overflow-hidden rounded-lg disabled:cursor-default sm:w-44"
                >
                  {still && (
                    <LoadingImage
                      src={still}
                      alt=""
                      loading="lazy"
                      potato="size-7"
                      className="size-full object-cover"
                    />
                  )}
                  {onPlay && (
                    <span className="absolute inset-0 grid place-items-center bg-black/30 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                      <span className="grid size-10 place-items-center rounded-full bg-black/60">
                        <Icon name="play" className="size-5 text-white" />
                      </span>
                    </span>
                  )}
                  {resume && (
                    <span className="absolute inset-x-0 bottom-0 h-1 bg-white/25">
                      <span
                        className="bg-accent block h-full"
                        style={{
                          width: `${(resume.position_seconds / resume.duration_seconds) * 100}%`,
                        }}
                      />
                    </span>
                  )}
                </button>
                <div className="min-w-0 flex-1">
                  <p className="font-medium">
                    <span className="text-muted">{ep.episode_number}.</span> {ep.name}
                  </p>
                  <p className="text-muted text-xs">
                    {[
                      ep.air_date ? dateFmt.format(new Date(ep.air_date)) : null,
                      formatRuntime(ep.runtime),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                  {ep.overview && (
                    <p className="text-text/80 mt-1 line-clamp-3 text-sm">{ep.overview}</p>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
