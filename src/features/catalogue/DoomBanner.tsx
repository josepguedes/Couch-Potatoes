import { useState } from 'react';
import { Link } from 'react-router-dom';
import { LoadingImage } from '@/components/ui/LoadingImage';
import { Countdown } from '@/features/upcoming/Countdown';
import { formatRelease } from '@/features/upcoming/release';
import { useI18n } from '@/i18n/i18n';
import { useTmdb } from '@/lib/tmdb/hooks';
import { tmdbImage } from '@/lib/tmdb/images';
import { detailsPath, type MediaSummary, type Paged } from '@/lib/tmdb/types';

/** If TMDB has no date yet. */
const FALLBACK_RELEASE = '2026-12-18';
/** The banner goes away a month after the premiere. */
const HIDE_AFTER_DAYS = 30;

const EMBERS = [8, 18, 29, 41, 52, 63, 74, 85, 94];

/** "Doom is coming": a themed countdown to Avengers: Doomsday, between the carousel and the rows. */
export function DoomBanner() {
  const { t, lang } = useI18n();
  const [now] = useState(() => Date.now());
  const search = useTmdb<Paged<MediaSummary>>('search/movie', { query: 'Avengers: Doomsday' });
  const movie = search.data?.results.find((m) => /doomsday/i.test(m.title ?? ''));
  if (!movie) return null;

  const date = movie.release_date || FALLBACK_RELEASE;
  const [y, m, d] = date.split('-').map(Number);
  const daysSince = (now - new Date(y!, m! - 1, d).getTime()) / 86_400_000;
  if (daysSince > HIDE_AFTER_DAYS) return null;
  const backdrop = tmdbImage(movie.backdrop_path, 'w1280');

  return (
    <section
      aria-label={t('doom.title')}
      className="cp-doom relative isolate overflow-hidden rounded-2xl border border-[#3dff7a]/25 bg-black"
    >
      {backdrop && (
        <LoadingImage
          src={backdrop}
          alt=""
          loading="lazy"
          className="absolute inset-0 -z-30 size-full object-cover opacity-35 mix-blend-luminosity"
        />
      )}
      <div className="absolute inset-0 -z-20 bg-[radial-gradient(ellipse_at_80%_20%,rgba(61,255,122,0.28),transparent_55%),linear-gradient(to_right,rgba(0,0,0,0.95),rgba(0,12,4,0.7))]" />
      <div className="cp-doom-scan absolute inset-0 -z-10 opacity-30" />
      <div aria-hidden className="absolute inset-0 -z-10 overflow-hidden">
        {EMBERS.map((left, i) => (
          <span
            key={left}
            className="cp-doom-ember absolute bottom-0 size-1 rounded-full bg-[#7dff9f]"
            style={{
              left: `${left}%`,
              animationDelay: `${(i * 0.9) % 6}s`,
              animationDuration: `${5 + (i % 4)}s`,
            }}
          />
        ))}
      </div>

      <div className="flex flex-col gap-4 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-7">
        <div className="flex min-w-0 flex-col gap-1">
          <p className="text-[10px] font-bold tracking-[0.3em] text-[#3dff7a] uppercase">
            {movie.title} · {formatRelease(date, lang)}
          </p>
          <h2 className="cp-doom-title text-2xl leading-none font-black tracking-tight text-white uppercase sm:text-3xl">
            {t('doom.title')}
          </h2>
          <Link
            to={detailsPath('movie', movie.id)}
            className="mt-1 text-sm font-semibold text-[#3dff7a] hover:underline"
          >
            {t('doom.cta')} →
          </Link>
        </div>
        <div className="[&_span.text-3xl]:text-2xl [&_span.text-white]:drop-shadow-[0_0_12px_rgba(61,255,122,0.55)]">
          <Countdown date={date} tiles />
        </div>
      </div>
    </section>
  );
}
