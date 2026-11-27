import { describe, expect, it } from 'vitest';
import { resolveTmdbRequest, tmdbPathOf } from '../api/_lib/tmdb-routes';

const q = (s = '') => new URLSearchParams(s);

describe('resolveTmdbRequest', () => {
  it.each([
    'trending/all/week',
    'movie/now_playing',
    'tv/on_the_air',
    'discover/movie',
    'search/multi',
    'genre/tv/list',
    'movie/603',
    'tv/1396',
    'tv/1396/season/2',
    'movie/603/watch/providers',
    'find/tt0133093',
  ])('allows %s', (path) => {
    expect(resolveTmdbRequest(path, q())).not.toBeNull();
  });

  it.each([
    'account/123',
    'authentication',
    'movie/603/rating',
    'list/1',
    'tv/1396/season/2/episode/1/rating',
    '../3/account',
    'movie/abc',
    'trending/person/week',
  ])('blocks %s', (path) => {
    expect(resolveTmdbRequest(path, q())).toBeNull();
  });

  it('drops unknown params and always disables adult content', () => {
    const r = resolveTmdbRequest(
      'discover/movie',
      q('with_genres=28&api_key=x&include_adult=true'),
    );
    expect(r?.search.get('with_genres')).toBe('28');
    expect(r?.search.has('api_key')).toBe(false);
    expect(r?.search.get('include_adult')).toBe('false');
  });

  it('filters append_to_response to the allowlist', () => {
    const r = resolveTmdbRequest(
      'movie/603',
      q('append_to_response=credits,videos,account_states,watch/providers'),
    );
    expect(r?.search.get('append_to_response')).toBe('credits,videos,watch/providers');
  });

  it('rejects bad page numbers and odd characters', () => {
    expect(resolveTmdbRequest('movie/popular', q('page=0'))).toBeNull();
    expect(resolveTmdbRequest('movie/popular', q('page=501'))).toBeNull();
    expect(resolveTmdbRequest('search/multi', q('query=<script>'))).toBeNull();
  });

  it('accepts accented search text', () => {
    expect(resolveTmdbRequest('search/multi', q('query=Pátio das Cantigas'))).not.toBeNull();
  });

  it('gives long cache times to stable data', () => {
    expect(resolveTmdbRequest('genre/movie/list', q())!.ttl).toBe(7 * 86400);
    expect(resolveTmdbRequest('trending/all/day', q())!.ttl).toBe(3600);
  });

  it('produces stable, sorted query strings', () => {
    const a = resolveTmdbRequest('discover/tv', q('page=2&language=pt-PT'))!;
    const b = resolveTmdbRequest('discover/tv', q('language=pt-PT&page=2'))!;
    expect(a.search.toString()).toBe(b.search.toString());
  });
});

describe('tmdbPathOf', () => {
  const of = (u: string) => tmdbPathOf(new URL(u, 'https://x.test'));

  it('reads the path parameter', () => {
    expect(of('/api/tmdb?path=trending/all/week&language=en-US')).toBe('trending/all/week');
    expect(of('/api/tmdb?path=trending%2Fall%2Fweek')).toBe('trending/all/week');
    expect(of('/api/tmdb?path=movie/603&language=pt-PT')).toBe('movie/603');
  });

  it('still reads the older form, where the path is in the URL', () => {
    expect(of('/api/tmdb/trending/all/week?language=en-US')).toBe('trending/all/week');
    expect(of('/api/tmdb/movie/603')).toBe('movie/603');
  });

  it('gives nothing when there is no path', () => {
    expect(of('/api/tmdb')).toBe('');
    expect(of('/api/tmdb/[...path]')).toBe('');
  });
});
