import { describe, expect, it } from 'vitest';
import { pickImdb, type ImdbCandidate } from './cinemeta';

const c = (id: string, name: string, year: number | null): ImdbCandidate => ({ id, name, year });

describe('pickImdb', () => {
  const list = [
    c('tt0133093', 'The Matrix', 1999),
    c('tt0234215', 'The Matrix Reloaded', 2003),
    c('tt10838180', 'The Matrix Resurrections', 2021),
  ];

  it('picks the same name in the same year', () => {
    expect(pickImdb(list, ['The Matrix'], 1999)).toBe('tt0133093');
  });

  it('ignores case, accents and punctuation, and tries every name given', () => {
    expect(pickImdb([c('tt1', 'Amélie', 2001)], ['AMELIE'], 2001)).toBe('tt1');
    expect(
      pickImdb([c('tt2', 'Tropa de Elite', 2007)], ['Elite Squad', 'Tropa de Elite'], 2007),
    ).toBe('tt2');
  });

  it('accepts one year of difference (festival vs. release date), not more', () => {
    expect(pickImdb(list, ['The Matrix'], 2000)).toBe('tt0133093');
    expect(pickImdb(list, ['The Matrix'], 2005)).toBeNull();
  });

  it('prefers the closest year among remakes with the same name', () => {
    const remakes = [c('tt1', 'Dune', 1984), c('tt2', 'Dune', 2021)];
    expect(pickImdb(remakes, ['Dune'], 2021)).toBe('tt2');
  });

  it('returns null rather than a different title', () => {
    expect(pickImdb(list, ['Inception'], 2010)).toBeNull();
    expect(pickImdb([], ['The Matrix'], 1999)).toBeNull();
  });

  it('works without a year', () => {
    expect(pickImdb(list, ['The Matrix'], null)).toBe('tt0133093');
  });
});
