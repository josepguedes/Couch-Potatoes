import { Link, Navigate, useParams } from 'react-router-dom';
import { Spinner } from '@/components/ui/Spinner';
import { useI18n } from '@/i18n/i18n';
import { useTmdb } from '@/lib/tmdb/hooks';
import { detailsPath } from '@/lib/tmdb/types';
import { imdbIdOf } from './stremio';

type FindResult = { movie_results: { id: number }[]; tv_results: { id: number }[] };

/** /imdb/tt123 → our own details page, via TMDB's /find (addon catalogs use IMDb ids). */
export function ImdbRedirect() {
  const { t } = useI18n();
  const imdbId = imdbIdOf(useParams().imdbId ?? '');
  const { data, isPending, isError } = useTmdb<FindResult>(
    imdbId ? `find/${imdbId}` : null,
    { external_source: 'imdb_id' },
    7 * 24 * 60 * 60 * 1000,
  );

  if (imdbId && isPending) {
    return (
      <div className="text-accent grid place-items-center py-32">
        <Spinner className="size-10" />
      </div>
    );
  }

  const movie = data?.movie_results[0];
  const tv = data?.tv_results[0];
  if (!isError && movie) return <Navigate to={detailsPath('movie', movie.id)} replace />;
  if (!isError && tv) return <Navigate to={detailsPath('tv', tv.id)} replace />;

  return (
    <div className="grid place-items-center gap-4 py-24 text-center">
      <h1 className="text-2xl font-bold">{t('details.notFound')}</h1>
      <Link to="/" className="text-accent hover:underline">
        {t('notFound.back')}
      </Link>
    </div>
  );
}
