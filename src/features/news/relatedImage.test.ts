import { describe, expect, it } from 'vitest';
import { pickRelatedImage, titleCandidates } from './relatedImage';
import type { MediaSummary } from '@/lib/tmdb/types';

const r = (over: Partial<MediaSummary>): MediaSummary => ({
  id: 1,
  overview: '',
  poster_path: '/p.jpg',
  backdrop_path: '/b.jpg',
  vote_average: 7,
  vote_count: 100,
  ...over,
});

describe('titleCandidates', () => {
  it('finds quoted titles first', () => {
    expect(titleCandidates('‘Power: Legacy’ Adds Chloe Bailey and More to Cast')[0]).toBe(
      'Power: Legacy',
    );
    expect(titleCandidates('“Hexed” only picked up $32 million this weekend')[0]).toBe('Hexed');
  });

  it('finds proper-noun phrases and drops episode and review tails', () => {
    expect(titleCandidates('Nia Liston: The Merciless Maiden ‒ Episode 9')).toContain(
      'Nia Liston: The Merciless Maiden',
    );
    expect(titleCandidates('Michael Caine remembered by Morgan Freeman')).toEqual(
      expect.arrayContaining(['Michael Caine', 'Morgan Freeman']),
    );
  });
});

describe('pickRelatedImage', () => {
  it('uses a result only when its name is in the headline', () => {
    const results = [
      r({ id: 1, title: 'Hex', media_type: 'movie' }),
      r({ id: 2, title: 'Hexed', media_type: 'movie', backdrop_path: '/hexed.jpg' }),
    ];
    expect(pickRelatedImage(results, 'Disney needs a hit after “Hexed” flopped')).toEqual({
      path: '/hexed.jpg',
      kind: 'backdrop',
    });
    expect(
      pickRelatedImage([r({ title: 'Cars', media_type: 'movie' })], 'Scarsdale mayor resigns'),
    ).toBeNull();
  });

  it("falls back to a poster, and to a person's portrait", () => {
    expect(
      pickRelatedImage(
        [r({ title: 'Akane-banashi', backdrop_path: null })],
        'Akane-banashi gets a season 2',
      ),
    ).toEqual({
      path: '/p.jpg',
      kind: 'poster',
    });
    const person = {
      ...r({ name: 'Michael Caine', media_type: 'person' }),
      profile_path: '/mc.jpg',
    };
    expect(pickRelatedImage([person], 'Michael Caine dies at 93')).toEqual({
      path: '/mc.jpg',
      kind: 'profile',
    });
  });
});
