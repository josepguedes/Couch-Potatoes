import { describe, expect, it } from 'vitest';
import type { SeasonSummary } from '@/lib/tmdb/types';
import { canResume, firstEpisode, formatTime, isFinished, nextEpisode } from './progress';

const season = (n: number, count: number) =>
  ({ season_number: n, episode_count: count }) as SeasonSummary;
const seasons = [season(0, 3), season(1, 2), season(2, 3)];

describe('progress rules', () => {
  it('counts the end of a title as watched', () => {
    expect(isFinished(5400, 6000)).toBe(false);
    expect(isFinished(5550, 6000)).toBe(true); // 92.5 %
    expect(isFinished(1700, 1800)).toBe(true); // last 2 minutes
    expect(isFinished(10, 0)).toBe(false);
  });

  it('only offers resume after 30 s and before the end', () => {
    expect(canResume(10, 6000)).toBe(false);
    expect(canResume(600, 6000)).toBe(true);
    expect(canResume(5900, 6000)).toBe(false);
  });

  it('walks episodes across seasons and skips specials', () => {
    expect(firstEpisode(seasons)).toEqual({ season: 1, episode: 1 });
    expect(nextEpisode(seasons, { season: 1, episode: 1 })).toEqual({ season: 1, episode: 2 });
    expect(nextEpisode(seasons, { season: 1, episode: 2 })).toEqual({ season: 2, episode: 1 });
    expect(nextEpisode(seasons, { season: 2, episode: 3 })).toBeNull();
  });

  it('formats times', () => {
    expect(formatTime(83)).toBe('1:23');
    expect(formatTime(3723)).toBe('1:02:03');
    expect(formatTime(-5)).toBe('0:00');
  });
});
