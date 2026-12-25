import type { ReactNode } from 'react';
import { PageLoader } from '@/components/ui/LogoLoader';
import { Countdown } from '@/features/upcoming/Countdown';
import { episodeAired, formatRelease, movieNotOut } from '@/features/upcoming/release';
import { useI18n } from '@/i18n/i18n';
import { useSeason } from '@/lib/tmdb/hooks';
import type { PlayRequest } from './context';

function NotOutYet({
  title,
  date,
  onClose,
}: {
  title: string;
  date: string | null;
  onClose: () => void;
}) {
  const { t, lang } = useI18n();
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="app:bg-bg/85 app:backdrop-blur-2xl fixed inset-0 z-[100] grid place-items-center bg-black/95 p-6 text-center text-white"
    >
      <div className="cp-dialog app:p-9 flex max-w-md flex-col items-center gap-4">
        <p className="app:font-semibold app:tracking-tight text-2xl font-extrabold">{title}</p>
        {date && (
          <>
            <p className="text-accent app:text-sm app:font-semibold app:tracking-normal app:normal-case text-xs font-bold tracking-[0.2em] uppercase">
              {t('comingSoon.releases', { date: formatRelease(date, lang) })}
            </p>
            <Countdown date={date} tiles />
          </>
        )}
        <p className="text-sm text-white/70">{t('comingSoon.locked')}</p>
        <button
          type="button"
          onClick={onClose}
          className="rounded-full bg-white/10 px-6 py-2.5 text-sm font-semibold hover:bg-white/20"
        >
          {t('common.close')}
        </button>
      </div>
    </div>
  );
}

/**
 * Nothing plays before its release day, whatever the addons list: a "source" for something
 * that isn't out is not the real film or episode. Every way of starting playback passes here.
 */
export function ReleaseGate({
  request,
  onClose,
  children,
}: {
  request: PlayRequest;
  onClose: () => void;
  children: ReactNode;
}) {
  const episode = request.kind === 'tv' ? (request.episode ?? null) : null;
  const season = useSeason(request.tmdbId, episode === null ? null : (request.season ?? null));

  if (request.kind === 'movie') {
    return movieNotOut(request.releaseDate, request.status) ? (
      <NotOutYet title={request.title} date={request.releaseDate || null} onClose={onClose} />
    ) : (
      children
    );
  }
  if (episode === null || season.isError) return children;
  if (!season.data) {
    return (
      <div className="fixed inset-0 z-[100] bg-black">
        <PageLoader />
      </div>
    );
  }
  if (episodeAired(season.data.episodes, episode)) return children;
  const date = season.data.episodes.find((e) => e.episode_number === episode)?.air_date ?? null;
  return (
    <NotOutYet
      title={`${request.title} · S${request.season} E${episode}`}
      date={date}
      onClose={onClose}
    />
  );
}
