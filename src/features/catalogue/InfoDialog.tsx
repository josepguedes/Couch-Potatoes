import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { LoadingImage } from '@/components/ui/LoadingImage';
import { certification, formatRuntime } from '@/features/details/pick';
import { WatchlistButton } from '@/features/library/WatchlistButton';
import { PlayButton } from '@/features/player/PlayButton';
import { TMDB_REGION, useI18n } from '@/i18n/i18n';
import { useMovie, useTv } from '@/lib/tmdb/hooks';
import { tmdbImage } from '@/lib/tmdb/images';
import {
  detailsPath,
  kindOf,
  titleOf,
  yearOf,
  type MediaKind,
  type MediaSummary,
  type MovieDetails,
  type TvDetails,
} from '@/lib/tmdb/types';
import { Rating } from './PosterCard';

function Actions({ details, kind }: { details: MovieDetails | TvDetails; kind: MediaKind }) {
  const { t } = useI18n();
  return (
    <div className="flex flex-wrap items-center gap-3">
      <PlayButton details={details} kind={kind} />
      <Link
        to={detailsPath(kind, details.id)}
        className="inline-flex min-h-12 items-center gap-2 rounded-full border border-white/20 bg-white/10 px-5 text-sm font-semibold text-white transition-[background-color,transform] hover:bg-white/20 active:scale-[0.97]"
      >
        {t('home.moreInfo')} <span aria-hidden>→</span>
      </Link>
      <WatchlistButton tmdbId={details.id} mediaType={kind} />
    </div>
  );
}

/** A quick look at a title from the home carousel: picture, short summary, and where to go next. */
function InfoDialogView({
  item,
  details,
  onClose,
}: {
  item: MediaSummary;
  details: MovieDetails | TvDetails | undefined;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const dialog = useRef<HTMLDialogElement>(null);
  const kind = kindOf(item, 'movie');
  const image = tmdbImage(item.backdrop_path, 'w780');

  useEffect(() => {
    const d = dialog.current;
    if (d && !d.open) d.showModal();
  }, []);

  const facts = [
    yearOf(item),
    kind === 'movie' && details ? formatRuntime((details as MovieDetails).runtime) : null,
    kind === 'tv' && details
      ? t('details.seasonCount', { n: (details as TvDetails).number_of_seasons })
      : null,
    details ? certification(details, TMDB_REGION) : null,
  ].filter(Boolean);

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      onClick={(e) => e.target === dialog.current && onClose()}
      aria-label={titleOf(item)}
      className="cp-dialog bg-surface m-auto max-h-[92dvh] w-[min(94vw,44rem)] animate-[cp-appear_.25s_ease-out] overflow-y-auto rounded-3xl border border-white/10 p-0 text-white shadow-2xl shadow-black/70 backdrop:bg-black/75 backdrop:backdrop-blur-sm"
    >
      <div className="relative aspect-video w-full overflow-hidden">
        {image && <LoadingImage src={image} alt="" className="size-full object-cover" />}
        <div className="from-surface absolute inset-0 bg-gradient-to-t via-transparent to-black/30" />
        <button
          type="button"
          onClick={onClose}
          aria-label={t('common.close')}
          autoFocus
          className="absolute top-3 right-3 grid size-10 place-items-center rounded-full bg-black/55 text-lg backdrop-blur transition-colors hover:bg-black/80"
        >
          ✕
        </button>
      </div>

      <div className="-mt-12 flex flex-col gap-4 px-5 pb-6 sm:px-8 sm:pb-8">
        <div className="relative flex flex-col gap-2">
          <p className="text-accent text-xs font-semibold tracking-[0.2em] uppercase">
            {t(kind === 'movie' ? 'catalogue.movie' : 'catalogue.series')}
          </p>
          <h2 className="text-3xl leading-tight font-extrabold sm:text-4xl">{titleOf(item)}</h2>
          <div className="text-muted flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            <Rating value={item.vote_average} />
            {facts.map((f) => (
              <span key={f}>{f}</span>
            ))}
          </div>
        </div>

        {details?.genres?.length ? (
          <ul className="flex flex-wrap gap-2">
            {details.genres.slice(0, 4).map((g) => (
              <li key={g.id} className="rounded-full bg-white/10 px-3 py-1 text-xs font-medium">
                {g.name}
              </li>
            ))}
          </ul>
        ) : null}

        <p className="text-text/90 line-clamp-6 leading-relaxed">
          {item.overview || t('details.noOverview')}
        </p>

        {details ? (
          <Actions details={details} kind={kind} />
        ) : (
          <div className="h-12 w-48 animate-pulse rounded-full bg-white/10" />
        )}
      </div>
    </dialog>
  );
}

// The details (genres, runtime, certificate, and the Watch button) arrive after the dialog opens.
function MovieInfo({ item, onClose }: { item: MediaSummary; onClose: () => void }) {
  return <InfoDialogView item={item} details={useMovie(item.id).data} onClose={onClose} />;
}
function TvInfo({ item, onClose }: { item: MediaSummary; onClose: () => void }) {
  return <InfoDialogView item={item} details={useTv(item.id).data} onClose={onClose} />;
}

export function InfoDialog(props: { item: MediaSummary; onClose: () => void }) {
  return kindOf(props.item, 'movie') === 'movie' ? <MovieInfo {...props} /> : <TvInfo {...props} />;
}
