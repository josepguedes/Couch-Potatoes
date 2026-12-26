import type { ReactNode } from 'react';
import { Ambient } from '@/components/Ambient';
import { LoadingImage } from '@/components/ui/LoadingImage';
import { TitleArt } from '@/features/catalogue/TitleArt';
import { useI18n } from '@/i18n/i18n';
import { heroImage, tmdbImage } from '@/lib/tmdb/images';
import { titleOf, yearOf, type MediaKind, type MediaSummary } from '@/lib/tmdb/types';
import { useKnownTitle } from './knownTitle';

type Pictures = { backdrop_path: string | null; poster_path: string | null };

/** The top of a title's page on a computer: its scene, its name, and what is given to it. */
export function PcTitleHero({
  kind,
  id,
  name,
  pictures,
  children,
}: {
  kind: MediaKind;
  id: number;
  name: string;
  pictures: Pictures | null;
  children: ReactNode;
}) {
  const scene = heroImage(pictures ?? undefined);
  const poster = scene ? undefined : tmdbImage(pictures?.poster_path, 'w500');
  return (
    <header className="phone:mt-[calc(var(--under-bar)-var(--bar))] pc:-mt-30 pc:md:-mt-24 pc:lg:-mx-10 relative -mx-4 lg:-mx-8">
      <Ambient path={pictures?.backdrop_path ?? pictures?.poster_path} />
      <div className="cp-melt phone:max-md:portrait:bottom-[30%] pc:md:-left-18 absolute inset-0 overflow-hidden">
        {scene && (
          <LoadingImage
            {...scene}
            potato="size-10"
            alt=""
            fetchPriority="high"
            className="absolute inset-0 size-full object-cover object-[center_20%]"
          />
        )}
        <div className="from-bg/90 via-bg/45 phone:max-md:hidden absolute inset-0 bg-gradient-to-r to-transparent to-70%" />
      </div>
      {/* No scene from it: its poster takes the place. */}
      {poster && (
        <div className="cp-card absolute! right-10 bottom-6 hidden aspect-[2/3] h-[min(30rem,60svh)] lg:block">
          <LoadingImage src={poster} alt="" className="size-full object-cover" />
        </div>
      )}
      <div className="phone:max-md:items-center phone:max-md:text-center phone:max-md:portrait:min-h-[74svh] phone:max-md:[&>div]:justify-center relative flex min-h-[max(30rem,74svh)] max-w-2xl flex-col items-start justify-end gap-5 px-4 pt-36 pb-4 lg:px-10">
        <TitleArt kind={kind} id={id} name={name} />
        {children}
      </div>
    </header>
  );
}

/** Opened at once with what the lists already know, while the rest arrives. */
export function PcTitlePreview({ kind, id }: { kind: MediaKind; id: number }) {
  const { t } = useI18n();
  const known: MediaSummary | null = useKnownTitle(kind, id);
  return (
    <div role="status" aria-label={t('common.loading')}>
      <PcTitleHero kind={kind} id={id} name={known ? titleOf(known) : ''} pictures={known}>
        <p className="text-text/70 flex h-5 items-center gap-x-4 text-sm font-medium">
          {known && known.vote_average > 0 && (
            <span className="text-text font-semibold">
              <span className="text-accent">★</span> {known.vote_average.toFixed(1)}
            </span>
          )}
          {known && yearOf(known)}
        </p>
        <p className="text-text/85 line-clamp-3 min-h-14 max-w-xl text-[17px] leading-relaxed text-pretty">
          {known?.overview}
        </p>
        <div className="mt-2 flex items-center gap-3" aria-hidden>
          <span className="bg-text/12 h-12 w-32 animate-pulse rounded-full" />
          <span className="bg-text/12 h-12 w-40 animate-pulse rounded-full" />
          <span className="bg-text/12 h-12 w-32 animate-pulse rounded-full" />
        </div>
      </PcTitleHero>
    </div>
  );
}
