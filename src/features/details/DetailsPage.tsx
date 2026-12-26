import { Link, useParams } from 'react-router-dom';
import { Alert } from '@/components/ui/Alert';
import { useI18n } from '@/i18n/i18n';
import { homePath } from '@/lib/desktop';
import { useMovie, useTv } from '@/lib/tmdb/hooks';
import { TmdbError } from '@/lib/tmdb/client';
import { type MediaKind, type MovieDetails, type TvDetails } from '@/lib/tmdb/types';
import { PcDetails } from './PcDetails';
import { PcTitlePreview } from './PcTitleHero';

export function DetailsPage({ kind }: { kind: MediaKind }) {
  const { id } = useParams();
  const numericId = Number(id);
  if (!Number.isInteger(numericId) || numericId <= 0) return <NotFoundTitle />;
  return kind === 'movie' ? <MovieLoader id={numericId} /> : <TvLoader id={numericId} />;
}

function MovieLoader({ id }: { id: number }) {
  const q = useMovie(id);
  return <Loaded query={q} kind="movie" id={id} />;
}

function TvLoader({ id }: { id: number }) {
  const q = useTv(id);
  return <Loaded query={q} kind="tv" id={id} />;
}

type Query = {
  data: MovieDetails | TvDetails | undefined;
  isPending: boolean;
  error: unknown;
};

function Loaded({ query, kind, id }: { query: Query; kind: MediaKind; id: number }) {
  const { t } = useI18n();
  if (query.isPending) {
    return <PcTitlePreview kind={kind} id={id} />;
  }
  if (query.error instanceof TmdbError && query.error.status === 404) return <NotFoundTitle />;
  if (query.error || !query.data) return <Alert tone="error">{t('error.generic')}</Alert>;
  return <PcDetails details={query.data} kind={kind} />;
}

function NotFoundTitle() {
  const { t } = useI18n();
  return (
    <div className="grid place-items-center gap-4 py-24 text-center">
      <h1 className="text-2xl font-bold">{t('details.notFound')}</h1>
      <Link to={homePath} className="text-accent hover:underline">
        {t('notFound.back')}
      </Link>
    </div>
  );
}
