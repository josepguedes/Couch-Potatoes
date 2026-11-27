import { describe, expect, it } from 'vitest';
import type { Video } from '@/lib/tmdb/types';
import { formatRuntime, pickTrailer } from './pick';

const v = (p: Partial<Video>): Video => ({
  key: 'k',
  site: 'YouTube',
  type: 'Trailer',
  official: false,
  name: '',
  iso_639_1: 'en',
  ...p,
});

describe('pickTrailer', () => {
  it('prefers an official trailer in the UI language', () => {
    const vids = [
      v({ key: 'teaser-pt', type: 'Teaser', iso_639_1: 'pt', official: true }),
      v({ key: 'trailer-en', official: true }),
      v({ key: 'trailer-pt', iso_639_1: 'pt', official: true }),
      v({ key: 'vimeo', site: 'Vimeo', iso_639_1: 'pt' }),
    ];
    expect(pickTrailer(vids, 'pt')?.key).toBe('trailer-pt');
    expect(pickTrailer(vids, 'en')?.key).toBe('trailer-en');
  });

  it('falls back to a teaser, and ignores featurettes', () => {
    expect(
      pickTrailer([v({ key: 'f', type: 'Featurette' }), v({ key: 't', type: 'Teaser' })], 'en')
        ?.key,
    ).toBe('t');
    expect(pickTrailer([v({ type: 'Clip' })], 'en')).toBeUndefined();
    expect(pickTrailer(undefined, 'en')).toBeUndefined();
  });
});

describe('formatRuntime', () => {
  it.each([
    [136, '2h 16m'],
    [45, '45m'],
    [60, '1h 00m'],
    [null, null],
    [0, null],
  ])('%s → %s', (input, out) => expect(formatRuntime(input)).toBe(out));
});
