import { LoadingImage } from '@/components/ui/LoadingImage';
import { Rating } from '@/features/catalogue/PosterCard';
import { useI18n } from '@/i18n/i18n';
import { tmdbImage } from '@/lib/tmdb/images';
import { titleOf, yearOf, type MediaKind } from '@/lib/tmdb/types';
import { useKnownTitle } from './knownTitle';

/** On a phone, a tap opens the title at once: its picture and name, while the rest arrives. */
export function PhoneTitlePreview({ kind, id }: { kind: MediaKind; id: number }) {
  const { t } = useI18n();
  const known = useKnownTitle(kind, id);
  const picture = tmdbImage(known?.backdrop_path ?? null, 'w1280');
  return (
    <div role="status" aria-label={t('common.loading')} className="flex flex-col gap-8">
      <div className="relative -mx-4 mt-(--under-bar) overflow-hidden">
        <div className="bg-surface absolute inset-x-0 top-0 h-[75vw] max-h-[60svh]">
          {picture && (
            <LoadingImage src={picture} alt="" className="size-full object-cover object-top" />
          )}
        </div>
        <div className="from-bg via-bg/10 absolute inset-x-0 top-0 h-[calc(75vw+1px)] bg-gradient-to-t to-transparent" />
        <div className="relative flex flex-col gap-3 px-4 pt-[60vw]">
          <p className="text-accent text-xs font-semibold tracking-widest uppercase">
            {t(kind === 'movie' ? 'catalogue.movie' : 'catalogue.series')}
          </p>
          {known ? (
            <h1 className="text-3xl font-extrabold">{titleOf(known)}</h1>
          ) : (
            <div className="bg-surface-2 h-9 w-2/3 rounded-lg" />
          )}
          <div className="text-muted flex h-5 items-center gap-x-3 text-sm">
            {known && <Rating value={known.vote_average} />}
            {known && yearOf(known)}
          </div>
          <div className="bg-surface-2 mt-2 h-12 rounded-full" />
          <div className="grid grid-cols-2 gap-2.5">
            <div className="bg-surface h-12 rounded-full" />
            <div className="bg-surface h-12 rounded-full" />
          </div>
        </div>
      </div>
    </div>
  );
}
