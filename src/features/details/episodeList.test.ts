import { describe, expect, it } from 'vitest';
import { findEpisodes, pageOf } from './episodeList';

const season = Array.from({ length: 60 }, (_, i) => ({
  episode_number: i + 1,
  name: i === 4 ? 'A Última Lição' : `Episódio ${i + 1}`,
}));

describe('pageOf', () => {
  it('opens a long season where the viewer is', () => {
    expect(pageOf(season, 1)).toBe(0);
    expect(pageOf(season, 24)).toBe(0);
    expect(pageOf(season, 25)).toBe(1);
    expect(pageOf(season, 60)).toBe(2);
  });
  it('starts at the beginning when there is no such episode', () => {
    expect(pageOf(season, 99)).toBe(0);
    expect(pageOf(season, undefined)).toBe(0);
  });
});

describe('findEpisodes', () => {
  it('finds by number, the exact one first', () => {
    expect(findEpisodes(season, '5').map((e) => e.episode_number)).toEqual([
      5, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59,
    ]);
  });
  it('finds by name without accents', () => {
    expect(findEpisodes(season, 'ultima licao').map((e) => e.episode_number)).toEqual([5]);
  });
  it('gives everything back for an empty search', () => {
    expect(findEpisodes(season, '  ')).toHaveLength(60);
  });
});
