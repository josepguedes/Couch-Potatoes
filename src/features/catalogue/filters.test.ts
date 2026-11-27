import { describe, expect, it } from 'vitest';
import { discoverParams, matchesFilters, readFilters, writeFilters } from './filters';

describe('filters', () => {
  it('reads valid params and ignores junk', () => {
    expect(readFilters(new URLSearchParams('genre=28&year=1999&rating=7&sort=rating'))).toEqual({
      genre: 28,
      year: 1999,
      rating: 7,
      sort: 'rating',
    });
    expect(readFilters(new URLSearchParams('genre=abc&year=99999&rating=0&sort=evil'))).toEqual({
      genre: null,
      year: null,
      rating: null,
      sort: 'popularity',
    });
  });

  it('writes and clears params, keeping unrelated ones', () => {
    const p = writeFilters(new URLSearchParams('q=matrix&genre=1'), {
      genre: null,
      year: 2001,
      sort: 'popularity',
    });
    expect(p.toString()).toBe('q=matrix&year=2001');
  });

  it('builds discover params per media type', () => {
    const f = { genre: 35, year: 2020, rating: 7, sort: 'popularity' as const };
    expect(discoverParams('movie', f)).toMatchObject({
      with_genres: 35,
      primary_release_year: 2020,
      'vote_average.gte': 7,
      'vote_count.gte': 150,
      sort_by: 'popularity.desc',
    });
    expect(discoverParams('tv', { ...f, sort: 'newest' })).toMatchObject({
      first_air_date_year: 2020,
      sort_by: 'first_air_date.desc',
    });
  });

  it('filters search results locally', () => {
    const item = {
      id: 1,
      overview: '',
      poster_path: null,
      backdrop_path: null,
      vote_average: 7.5,
      vote_count: 10,
      genre_ids: [18],
      release_date: '1999-03-31',
    };
    expect(matchesFilters(item, { genre: 18, year: 1999, rating: 7, sort: 'popularity' })).toBe(
      true,
    );
    expect(matchesFilters(item, { genre: 35, year: null, rating: null, sort: 'popularity' })).toBe(
      false,
    );
    expect(
      matchesFilters(item, { genre: null, year: 2000, rating: null, sort: 'popularity' }),
    ).toBe(false);
    expect(matchesFilters(item, { genre: null, year: null, rating: 8, sort: 'popularity' })).toBe(
      false,
    );
  });
});
