import { describe, expect, it } from 'vitest';
import { altPlayerUrl } from './altEmbed';

describe('altPlayerUrl', () => {
  it('builds a movie link with the subtitle language', () => {
    expect(altPlayerUrl({ kind: 'movie', tmdbId: 603, lang: 'pt' })).toBe(
      'https://vaplayer.ru/embed/movie/603?autoplay=1&ds_lang=pt',
    );
  });
  it('builds an episode link and resumes', () => {
    expect(altPlayerUrl({ kind: 'tv', tmdbId: 1396, season: 2, episode: 5, startAt: 61.9 })).toBe(
      'https://vaplayer.ru/embed/tv/1396/2/5?autoplay=1&startAt=61',
    );
  });
  it('ignores a resume point at the very start', () => {
    expect(altPlayerUrl({ kind: 'movie', tmdbId: 1, startAt: 2 })).not.toContain('startAt');
  });
});

import { advanceClock, clockTime, parseAltEvent } from './altEmbed';

describe('alt player clock', () => {
  const ev = (status: string, progress: number) => ({
    type: 'PLAYER_EVENT',
    data: { player_status: status, player_progress: progress, player_duration: 7200 },
  });

  it('reads the player messages and ignores others', () => {
    expect(parseAltEvent(ev('playing', 12.5))).toEqual({
      status: 'playing',
      progress: 12.5,
      duration: 7200,
    });
    expect(parseAltEvent({ type: 'other' })).toBeNull();
    expect(parseAltEvent(null)).toBeNull();
    expect(parseAltEvent(ev('playing', -1))).toBeNull();
  });

  it('counts time between messages while playing, and stops when paused', () => {
    const playing = advanceClock(null, parseAltEvent(ev('playing', 100))!, 1000);
    expect(clockTime(playing, 3500)).toBeCloseTo(102.5);
    const paused = advanceClock(playing, parseAltEvent(ev('paused', 103))!, 4000);
    expect(clockTime(paused, 9000)).toBe(103);
  });

  it('keeps playing or paused through a seek', () => {
    const playing = advanceClock(null, parseAltEvent(ev('playing', 10))!, 0);
    const seeked = advanceClock(playing, parseAltEvent(ev('seeked', 500))!, 100);
    expect(seeked.playing).toBe(true);
    expect(clockTime(seeked, 1100)).toBeCloseTo(501);
  });
});
