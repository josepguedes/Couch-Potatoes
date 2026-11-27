import { Link } from 'react-router-dom';
import { useI18n } from '@/i18n/i18n';
import { tmdbImage } from '@/lib/tmdb/images';
import { detailsPath, kindOf, titleOf, yearOf, type MediaSummary } from '@/lib/tmdb/types';
import { Rating } from './PosterCard';

export function Hero({ item }: { item: MediaSummary | undefined }) {
  const { t } = useI18n();

  if (!item) {
    return <div className="bg-surface -mx-4 -mt-6 h-[56vh] animate-pulse lg:-mx-8" aria-hidden />;
  }

  const kind = kindOf(item, 'movie');
  return (
    <section className="relative -mx-4 -mt-6 overflow-hidden lg:-mx-8">
      <img
        src={tmdbImage(item.backdrop_path, 'w1280')}
        srcSet={
          item.backdrop_path
            ? `${tmdbImage(item.backdrop_path, 'w780')} 780w, ${tmdbImage(item.backdrop_path, 'w1280')} 1280w, ${tmdbImage(item.backdrop_path, 'original')} 1920w`
            : undefined
        }
        sizes="100vw"
        alt=""
        fetchPriority="high"
        className="absolute inset-0 size-full object-cover object-top"
      />
      <div className="from-bg via-bg/60 to-bg/10 absolute inset-0 bg-gradient-to-t" />
      <div className="from-bg/90 via-bg/30 absolute inset-0 bg-gradient-to-r to-transparent" />
      <div className="relative flex min-h-[56vh] max-w-2xl flex-col justify-end gap-3 px-4 pt-24 pb-10 lg:px-8">
        <p className="text-accent text-xs font-semibold tracking-widest uppercase">
          {t('home.heroLabel')}
        </p>
        <h1 className="text-3xl font-extrabold drop-shadow sm:text-5xl">{titleOf(item)}</h1>
        <div className="text-muted flex items-center gap-3 text-sm">
          <Rating value={item.vote_average} />
          <span>{yearOf(item)}</span>
          <span>{t(kind === 'movie' ? 'catalogue.movie' : 'catalogue.series')}</span>
        </div>
        <p className="text-text/90 line-clamp-3 text-sm sm:text-base">{item.overview}</p>
        <div>
          <Link
            to={detailsPath(kind, item.id)}
            className="bg-accent text-bg hover:bg-accent-strong mt-2 inline-flex min-h-11 items-center rounded-lg px-5 font-semibold"
          >
            {t('home.moreInfo')}
          </Link>
        </div>
      </div>
    </section>
  );
}
