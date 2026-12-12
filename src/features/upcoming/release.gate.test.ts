import { describe, expect, it } from 'vitest';
import { episodeAired, movieNotOut } from './release';

const NOW = new Date(2026, 11, 8);
const eps = [
  { episode_number: 1, air_date: '2026-12-01' },
  { episode_number: 2, air_date: '2026-12-08' },
  { episode_number: 3, air_date: '2026-12-15' },
  { episode_number: 4, air_date: null },
];

describe('episodeAired', () => {
  it('is out on and after its day, not before', () => {
    expect(episodeAired(eps, 1, NOW)).toBe(true);
    expect(episodeAired(eps, 2, NOW)).toBe(true);
    expect(episodeAired(eps, 3, NOW)).toBe(false);
  });

  it('treats an unscheduled episode as not out, but not a show with no dates at all', () => {
    expect(episodeAired(eps, 4, NOW)).toBe(false);
    expect(episodeAired(eps, 9, NOW)).toBe(false);
    expect(episodeAired([{ episode_number: 1, air_date: null }], 1, NOW)).toBe(true);
  });
});

describe('movieNotOut', () => {
  it('goes by the date, else by the status', () => {
    expect(movieNotOut('2026-12-09', 'Released', NOW)).toBe(true);
    expect(movieNotOut('2026-12-08', 'Post Production', NOW)).toBe(false);
    expect(movieNotOut('', 'In Production', NOW)).toBe(true);
    expect(movieNotOut(null, undefined, NOW)).toBe(false);
  });
});
