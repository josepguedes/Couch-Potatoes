import { LoadingImage } from '@/components/ui/LoadingImage';
import { useState } from 'react';
import { useWatched } from '@/features/library/hooks';
import { canResume, type EpisodeRef } from '@/features/library/progress';
import { Icon } from '@/features/player/icons';
import type { WatchProgress } from '@/lib/database.types';
import { Alert } from '@/components/ui/Alert';
import { Spinner } from '@/components/ui/Spinner';
import { useI18n } from '@/i18n/i18n';
import { useSeason } from '@/lib/tmdb/hooks';
import { tmdbImage } from '@/lib/tmdb/images';
import type { SeasonSummary } from '@/lib/tmdb/types';
import { Countdown } from '@/features/upcoming/Countdown';
import { episodeAired } from '@/features/upcoming/release';
import { formatRuntime } from './pick';

const PAGE = 24;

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
  const [range, setRange] = useState(0);
  const watched = useWatched(tvId, 'tv');
  const { data, isPending, isError } = useSeason(tvId, selected);
  const dateFmt = new Intl.DateTimeFormat(lang === 'pt' ? 'pt-PT' : 'en-GB', {
    dateStyle: 'medium',
  });

  if (!ordered.length) return null;

  const current = ordered.find((s) => s.season_number === selected);
  const episodes = data?.episodes ?? [];
  // Long seasons (anime run for 100+) are split in ranges so the list stays short.
  const ranges = Array.from({ length: Math.ceil(episodes.length / PAGE) }, (_, i) => i);
  const shownRange = Math.min(range, Math.max(ranges.length - 1, 0));
  const visible =
    episodes.length > PAGE ? episodes.slice(shownRange * PAGE, (shownRange + 1) * PAGE) : episodes;
  const today = new Date().toISOString().slice(0, 10);
  // Only the episode that comes next gets a countdown; the ones after it are locked with their date.
  const nextId = episodes.find((e) => e.air_date && e.air_date > today)?.id;
  const year = current?.air_date?.slice(0, 4);

  const pick = (n: number) => {
    setSelected(n);
    setRange(0);
  };

  return (
    <section className="flex flex-col gap-5">
      <h2 className="text-lg font-semibold sm:text-xl">{t('details.episodes')}</h2>

      {ordered.length > 1 && (
        <div
          role="tablist"
          aria-label={t('details.season')}
          className="-mx-4 flex [scrollbar-width:none] gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:px-0 [&::-webkit-scrollbar]:hidden"
        >
          {ordered.map((s) => {
            const on = s.season_number === selected;
            return (
              <button
                key={s.id}
                role="tab"
                aria-selected={on}
                onClick={() => pick(s.season_number)}
                className={`min-h-11 shrink-0 rounded-full border px-4 text-sm font-semibold transition-colors ${
                  on
                    ? 'border-accent bg-accent text-bg'
                    : 'border-border bg-surface text-muted hover:border-accent hover:text-text'
                }`}
              >
                {s.season_number === 0 ? s.name : `${t('details.season')} ${s.season_number}`}
              </button>
            );
          })}
        </div>
      )}

      {current && (
        <div className="bg-surface border-border phone:max-md:hidden flex flex-col gap-1 rounded-xl border p-4">
          <p className="flex flex-wrap items-baseline gap-x-3 font-semibold">
            {current.name}
            <span className="text-muted text-sm font-normal">
              {[year, t('details.episodeCount', { n: current.episode_count })]
                .filter(Boolean)
                .join(' · ')}
            </span>
          </p>
          {current.overview && (
            <p className="text-text/80 line-clamp-2 text-sm">{current.overview}</p>
          )}
        </div>
      )}

      {ranges.length > 1 && (
        <div className="flex flex-wrap gap-2" role="tablist">
          {ranges.map((i) => {
            const from = i * PAGE + 1;
            const to = Math.min((i + 1) * PAGE, episodes.length);
            return (
              <button
                key={i}
                role="tab"
                aria-selected={i === shownRange}
                onClick={() => setRange(i)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold tabular-nums ${
                  i === shownRange ? 'bg-surface-2 text-text' : 'text-muted hover:text-text'
                }`}
              >
                {from}–{to}
              </button>
            );
          })}
        </div>
      )}

      {isPending ? (
        <Spinner className="text-accent size-8" />
      ) : isError ? (
        <Alert tone="error">{t('error.generic')}</Alert>
      ) : (
        <ol className="grid gap-3 xl:grid-cols-2">
          {visible.map((ep) => {
            const still = tmdbImage(ep.still_path, 'w300');
            const unreleased = !episodeAired(episodes, ep.episode_number);
            const isCurrent =
              progress?.season === ep.season_number && progress?.episode === ep.episode_number;
            const resume =
              isCurrent &&
              progress &&
              canResume(progress.position_seconds, progress.duration_seconds)
                ? progress
                : null;
            const ref = { season: ep.season_number, episode: ep.episode_number };
            const playable = Boolean(onPlay) && !unreleased;
            const seen = watched.isSeen(ref.season, ref.episode);
            return (
              <li
                key={ep.id}
                className={`bg-surface phone:max-md:gap-3 phone:max-md:p-2 flex gap-4 rounded-xl border p-3 ${
                  isCurrent ? 'border-accent/60' : 'border-border'
                } ${unreleased ? 'opacity-70' : ''}`}
              >
                <button
                  type="button"
                  disabled={!playable}
                  onClick={() => onPlay?.(ref, resume?.position_seconds ?? 0)}
                  aria-label={`${t('play.watch')} ${ep.episode_number}. ${ep.name}`}
                  className="group bg-surface-2 relative aspect-video w-32 shrink-0 self-start overflow-hidden rounded-lg disabled:cursor-default sm:w-44"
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
                  <span className="bg-bg/80 absolute top-1.5 left-1.5 rounded px-1.5 py-0.5 text-[11px] font-bold backdrop-blur">
                    {ep.episode_number}
                  </span>
                  {unreleased && (
                    <span className="absolute inset-0 grid place-items-center bg-black/50">
                      <Icon name="lock" className="size-7 text-white/80" />
                    </span>
                  )}
                  {playable && (
                    <span className="phone:bg-transparent phone:opacity-100 absolute inset-0 grid place-items-center bg-black/30 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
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
                  <div className="flex items-start gap-2">
                    <p className="line-clamp-1 min-w-0 flex-1 font-medium">{ep.name}</p>
                    {!unreleased && (
                      <button
                        type="button"
                        aria-pressed={seen}
                        onClick={() => watched.setSeen(!seen, ref.season, ref.episode)}
                        aria-label={`${t(seen ? 'watched.unmark' : 'watched.mark')}: ${ep.name}`}
                        title={t(seen ? 'watched.unmark' : 'watched.mark')}
                        className={`flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors ${
                          seen
                            ? 'border-accent bg-accent text-bg'
                            : 'border-border text-muted hover:border-accent hover:text-text'
                        }`}
                      >
                        <Icon name="check" className="size-3.5" />
                        {seen && t('watched.done')}
                      </button>
                    )}
                  </div>
                  <p className="text-muted text-xs">
                    {[
                      ep.air_date ? dateFmt.format(new Date(ep.air_date)) : null,
                      formatRuntime(ep.runtime),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                  {unreleased && ep.air_date ? (
                    ep.id === nextId ? (
                      <p className="text-accent mt-1 text-sm font-semibold">
                        {t('details.releasesIn')} <Countdown date={ep.air_date} />
                      </p>
                    ) : (
                      <p className="text-muted mt-1 text-sm">
                        {t('details.locked', { date: dateFmt.format(new Date(ep.air_date)) })}
                      </p>
                    )
                  ) : (
                    ep.overview && (
                      <p className="text-text/80 phone:max-md:line-clamp-2 phone:max-md:text-xs mt-1 line-clamp-3 text-sm">
                        {ep.overview}
                      </p>
                    )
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
