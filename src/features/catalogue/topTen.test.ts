import { beforeEach, describe, expect, it } from 'vitest';
import type { MediaSummary } from '@/lib/tmdb/types';
import {
  MIN_RATING,
  MIN_VOTES,
  MIN_VOTES_NEW,
  rankTitles,
  readSnapshot,
  writeSnapshot,
} from './topTen';

const NOW = new Date(2026, 11, 10);
const m = (id: number, over: Partial<MediaSummary> = {}): MediaSummary => ({
  id,
  title: `Movie ${id}`,
  overview: 'x',
  poster_path: '/p.jpg',
  backdrop_path: null,
  release_date: '2026-01-01',
  vote_average: 7.5,
  vote_count: 1000,
  ...over,
});

describe('rankTitles', () => {
  it('puts what is watched today first, and what is also liked above what is only watched', () => {
    const today = [m(1, { vote_average: 6.3 }), m(2, { vote_average: 8.4 }), m(3)];
    const week = [m(2, { vote_average: 8.4 }), m(1, { vote_average: 6.3 }), m(3)];
    const order = rankTitles([today, week], NOW).map((x) => x.id);
    expect(order[0]).toBe(2); // watched a lot and loved
    expect(order.indexOf(2)).toBeLessThan(order.indexOf(1));
  });

  it('leaves out titles that are not out yet, poster-less, poorly rated or barely voted', () => {
    const list = [
      m(1, { release_date: '2027-03-01' }),
      m(2, { poster_path: null }),
      m(3, { vote_average: MIN_RATING - 0.1 }),
      m(4, { vote_count: MIN_VOTES - 1 }),
      m(5),
    ];
    expect(rankTitles([list], NOW).map((x) => x.id)).toEqual([5]);
  });

  it('with a list of recent titles, leaves out all-time favourites even when they trend', () => {
    const old = m(1, { release_date: '1999-03-31' });
    const fresh = m(2, { release_date: '2026-10-01', vote_count: MIN_VOTES_NEW });
    const out = rankTitles([[old, fresh]], NOW, new Set([2]));
    expect(out.map((x) => x.id)).toEqual([2]);
  });

  it('counts a title once even when it is in several lists', () => {
    const out = rankTitles([[m(1), m(2)], [m(1)], [m(1)]], NOW);
    expect(out.filter((x) => x.id === 1)).toHaveLength(1);
  });
});

describe('the day snapshot', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => void store.set(k, v),
        removeItem: (k: string) => void store.delete(k),
        key: (i: number) => [...store.keys()][i] ?? null,
        get length() {
          return store.size;
        },
      },
    });
  });

  it('keeps the same list all day, and nothing from yesterday', () => {
    const list = [m(1), m(2), m(3)];
    writeSnapshot('movie', list, '2026-12-09');
    expect(readSnapshot('movie', '2026-12-09')?.map((x) => x.id)).toEqual([1, 2, 3]);
    writeSnapshot('movie', [m(4), m(5), m(6)], '2026-12-10');
    expect(readSnapshot('movie', '2026-12-09')).toBeNull();
    expect(readSnapshot('movie', '2026-12-10')?.map((x) => x.id)).toEqual([4, 5, 6]);
  });

  it('keeps movies and series apart', () => {
    writeSnapshot('movie', [m(1), m(2), m(3)], '2026-12-10');
    expect(readSnapshot('tv', '2026-12-10')).toBeNull();
  });

  it('ignores a list that is too short to show', () => {
    writeSnapshot('movie', [m(1)], '2026-12-10');
    expect(readSnapshot('movie', '2026-12-10')).toBeNull();
  });
});
