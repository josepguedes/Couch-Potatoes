import { describe, expect, it } from 'vitest';
import { alternativeVideoIds, type IdDeps } from './videoIds';
import { mapEpisode, type MetaVideo } from './episodeMap';

const v = (season: number, episode: number, released: string | null, name = ''): MetaVideo => ({
  season,
  episode,
  released,
  name,
});

// TMDB has one long season; Cinemeta splits it in two.
const cinemeta = [
  v(0, 1, '1998-07-26', 'A special'),
  v(1, 1, '2020-01-05T00:00:00.000Z', 'Pilot'),
  v(1, 2, '2020-01-12T00:00:00.000Z', 'Second'),
  v(2, 1, '2020-04-05T00:00:00.000Z', 'The new season'),
  v(2, 2, '2020-04-12T00:00:00.000Z', 'Back again'),
];

describe('mapEpisode', () => {
  it('is null when both lists number the episode the same', () => {
    expect(
      mapEpisode({ season: 1, episode: 2, air_date: '2020-01-12', name: 'Second' }, cinemeta),
    ).toBeNull();
  });

  it('finds the episode under the other numbering by when it aired', () => {
    expect(
      mapEpisode({ season: 1, episode: 14, air_date: '2020-04-12', name: null }, cinemeta),
    ).toEqual({
      season: 2,
      episode: 2,
    });
  });

  it('allows a day of difference for time zones', () => {
    expect(
      mapEpisode({ season: 1, episode: 14, air_date: '2020-04-11', name: null }, cinemeta),
    ).toEqual({
      season: 2,
      episode: 2,
    });
  });

  it('uses the name when there is no date, and never guesses', () => {
    expect(
      mapEpisode({ season: 1, episode: 9, air_date: null, name: 'Back Again!' }, cinemeta),
    ).toEqual({
      season: 2,
      episode: 2,
    });
    expect(
      mapEpisode({ season: 1, episode: 9, air_date: null, name: 'Something else' }, cinemeta),
    ).toBeNull();
    expect(
      mapEpisode({ season: 1, episode: 9, air_date: '2019-01-01', name: null }, cinemeta),
    ).toBeNull();
  });

  it('does not pick between two episodes of the same day', () => {
    const double = [v(1, 1, '2020-01-05', 'One'), v(1, 2, '2020-01-05', 'Two')];
    expect(
      mapEpisode({ season: 3, episode: 7, air_date: '2020-01-05', name: null }, double),
    ).toBeNull();
    expect(
      mapEpisode({ season: 3, episode: 7, air_date: '2020-01-05', name: 'Two' }, double),
    ).toEqual({
      season: 1,
      episode: 2,
    });
  });
});

describe('alternativeVideoIds', () => {
  const deps = (over: Partial<IdDeps> = {}): IdDeps => ({
    findImdb: async () => null,
    videos: async () => cinemeta,
    episode: async (_id, ep) => ({ ...ep, air_date: '2020-04-12', name: null }),
    ...over,
  });
  const ref = { kind: 'tv' as const, imdbId: 'tt1', tmdbId: 5, names: ['Show'], year: 2020 };

  it('offers the episode under Cinemeta numbering', async () => {
    expect(
      await alternativeVideoIds(ref, { season: 1, episode: 14 }, 'en', undefined, deps()),
    ).toEqual(['tt1:2:2']);
  });

  it('offers the other IMDb id Cinemeta knows the title by, with both numberings', async () => {
    const ids = await alternativeVideoIds(
      ref,
      { season: 1, episode: 14 },
      'en',
      undefined,
      deps({ findImdb: async () => 'tt2' }),
    );
    expect(ids).toEqual(['tt1:2:2', 'tt2:1:14', 'tt2:2:2']);
  });

  it('offers only the other id for a movie, and nothing when the ids agree', async () => {
    const movie = { ...ref, kind: 'movie' as const };
    expect(
      await alternativeVideoIds(
        movie,
        null,
        'en',
        undefined,
        deps({ findImdb: async () => 'tt9' }),
      ),
    ).toEqual(['tt9']);
    expect(
      await alternativeVideoIds(
        movie,
        null,
        'en',
        undefined,
        deps({ findImdb: async () => 'tt1' }),
      ),
    ).toEqual([]);
  });

  it('survives a lookup that fails', async () => {
    const boom = async () => {
      throw new Error('down');
    };
    expect(
      await alternativeVideoIds(
        ref,
        { season: 1, episode: 14 },
        'en',
        undefined,
        deps({ findImdb: boom, videos: boom, episode: boom }),
      ),
    ).toEqual([]);
  });
});
