import { useState } from 'react';
import { LazyMount } from '@/components/LazyMount';
import { Segments } from '@/components/ui/Segments';
import { AddonShelf } from '@/features/addons/AddonShelf';
import { ChristmasMovies } from '@/features/christmas/ChristmasBanner';
import { useChristmas } from '@/features/christmas/christmas';
import { ContinueWatchingRow, WatchlistRow } from '@/features/library/HomeRows';
import { useI18n } from '@/i18n/i18n';
import { HOME_ROWS, LIVE_MS, useTmdb } from '@/lib/tmdb/hooks';
import { isAnime, type MediaSummary, type Paged } from '@/lib/tmdb/types';
import { MediaRow, ScrollRow } from './MediaRow';
import { PcSpotlight } from './PcSpotlight';
import { TopTenRow } from './TopTenRow';
import { WIDE_ITEM, WideCard } from './WideCard';

/**
 * Home on a computer: what you were watching first, then one row for each question ("what is
 * everyone watching?", "what is popular?", "what is coming?"), switched instead of repeated.
 */
export function PcHome({ heroes }: { heroes: MediaSummary[] }) {
  const christmas = useChristmas();
  return (
    <div className="phone:max-md:gap-6 flex flex-col gap-10">
      <PcSpotlight items={heroes} kind="movie" />
      <div className="phone:max-md:gap-10 flex flex-col gap-16 empty:hidden">
        <ContinueWatchingRow />
        <TopTen />
        <LazyMount>
          <Popular />
        </LazyMount>
        <WatchlistRow />
        {christmas && (
          <LazyMount>
            <ChristmasMovies />
          </LazyMount>
        )}
        <LazyMount>
          <Upcoming />
        </LazyMount>
        <LazyMount>
          <AddonShelf />
        </LazyMount>
      </div>
    </div>
  );
}

function TopTen() {
  const { t } = useI18n();
  const [kind, setKind] = useState<'movie' | 'tv'>('movie');
  return (
    <TopTenRow
      key={kind}
      kind={kind}
      title={t('home.top10')}
      aside={
        <Segments
          label={t('home.top10')}
          value={kind}
          onPick={setKind}
          options={[
            { id: 'movie', label: t('nav.movies') },
            { id: 'tv', label: t('nav.series') },
          ]}
        />
      }
    />
  );
}

const POPULAR = {
  now: { key: 'nav.movies', href: '/movies' },
  series: { key: 'nav.series', href: '/series' },
  anime: { key: 'nav.anime', href: '/anime' },
} as const;
type PopularId = keyof typeof POPULAR;

function Popular() {
  const { t } = useI18n();
  const [id, setId] = useState<PopularId>('now');
  return (
    <Row
      key={id}
      id={id}
      title={t('home.popular')}
      href={POPULAR[id].href}
      aside={
        <Segments
          label={t('home.popular')}
          value={id}
          onPick={setId}
          options={(Object.keys(POPULAR) as PopularId[]).map((k) => ({
            id: k,
            label: t(POPULAR[k].key),
          }))}
        />
      }
    />
  );
}

/** What is on its way, with the day it comes out. */
function Upcoming() {
  const { t } = useI18n();
  const row = HOME_ROWS.find((r) => r.id === 'upcoming')!;
  const { data } = useTmdb<Paged<MediaSummary>>(row.path, row.params, undefined, LIVE_MS);
  const items = data?.results.filter((m) => m.backdrop_path) ?? [];
  if (!items.length) return null;
  return (
    <ScrollRow title={t('home.upcoming')} href="/coming-soon">
      {items.map((m) => (
        <li key={m.id} className={WIDE_ITEM}>
          <WideCard item={m} kind={row.kind} />
        </li>
      ))}
    </ScrollRow>
  );
}

function Row({
  id,
  title,
  href,
  aside,
}: {
  id: string;
  title: string;
  href: string;
  aside?: React.ReactNode;
}) {
  const row = HOME_ROWS.find((r) => r.id === id)!;
  const { data, isPending, isError } = useTmdb<Paged<MediaSummary>>(
    row.path,
    row.params,
    undefined,
    LIVE_MS,
  );
  return (
    <MediaRow
      title={title}
      items={data?.results.filter(
        (m) => m.media_type !== 'person' && (id === 'anime' || !isAnime(m)),
      )}
      kind={row.kind}
      loading={isPending}
      error={isError}
      href={href}
      aside={aside}
    />
  );
}
