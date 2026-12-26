import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PageLoader } from '@/components/ui/LogoLoader';
import type { MessageKey } from '@/i18n/en';
import { usePageReady } from '@/lib/preload';
import { useNow } from '@/lib/clock';
import { LIVE_MS, useTmdb } from '@/lib/tmdb/hooks';
import { type MediaSummary, type Paged } from '@/lib/tmdb/types';
import { freshAnime, newAnime, type Query } from './animeLists';
import { BrowsePage } from './BrowsePage';
import { PcAnime } from './PcAnime';

/** The carousel moves on to the next set of anime this often. */
const ROTATE_MS = 3 * 60 * 60 * 1000;

function useList(q: Query, refreshMs?: number) {
  return useTmdb<Paged<MediaSummary>>(q.path, q.params, undefined, refreshMs);
}

/** /anime: the landing page; filters, genre or "Browse all" open the full grid. */
export function AnimePage() {
  const [params] = useSearchParams();
  const browsing = ['browse', 'genre', 'year', 'rating', 'sort', 'type'].some((k) => params.has(k));
  return browsing ? <BrowsePage section="anime" /> : <AnimeLanding />;
}

// ── Season ────────────────────────────────────────────────────────────────────
const SEASONS = [
  { key: 'anime.season.winter', from: '01-01', to: '03-31' },
  { key: 'anime.season.spring', from: '04-01', to: '06-30' },
  { key: 'anime.season.summer', from: '07-01', to: '09-30' },
  { key: 'anime.season.fall', from: '10-01', to: '12-31' },
] as const satisfies readonly { key: MessageKey; from: string; to: string }[];

function currentSeason(now = new Date()) {
  const season = SEASONS[Math.floor(now.getMonth() / 3)]!;
  const y = now.getFullYear();
  return { ...season, year: y, from: `${y}-${season.from}`, to: `${y}-${season.to}` };
}

function AnimeLanding() {
  const season = useMemo(() => currentSeason(), []);

  // The carousel is new anime (started within the last months) with an episode out lately:
  // long runners like Naruto or One Piece keep airing but are not new.
  const fresh = useList(freshAnime(), LIVE_MS);
  // Too few: look further back (a season that started a year ago may still be airing).
  const withBackdrop = (r?: Paged<MediaSummary>) =>
    (r?.results ?? []).filter((m) => m.backdrop_path);
  const needMore = Boolean(fresh.data) && withBackdrop(fresh.data).length < 3;
  const wider = useTmdb<Paged<MediaSummary>>(
    needMore ? 'discover/tv' : null,
    newAnime(18, 21).params,
    undefined,
    LIVE_MS,
  );
  const airing = needMore ? wider : fresh;
  // More candidates than slides: the set shifts every few hours, so the carousel is not the
  // same all day, and the list itself is looked at again every half hour.
  const pool = withBackdrop(airing.data).slice(0, 12);
  const block = Math.floor(useNow(10 * 60_000) / ROTATE_MS);
  const shift = pool.length ? block % pool.length : 0;
  const heroes = [...pool.slice(shift), ...pool.slice(0, shift)]
    .slice(0, 6)
    .map((m) => ({ ...m, media_type: 'tv' as const }));
  const ready = usePageReady(airing.isError || Boolean(airing.data), 'anime', 10_000);

  return ready ? <PcAnime heroes={heroes} season={season} /> : <PageLoader />;
}
