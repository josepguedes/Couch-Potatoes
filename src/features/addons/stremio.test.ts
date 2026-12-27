import { describe, expect, it } from 'vitest';
import type { Addon } from '@/lib/database.types';
import {
  addonBaseUrl,
  imdbIdOf,
  listableCatalogs,
  parseMetas,
  parseStreams,
  resourceUrl,
  stremioType,
  supports,
  videoId,
} from './stremio';

describe('URLs', () => {
  it('derives the base and resource URLs', () => {
    expect(addonBaseUrl('https://x.com/cfg/manifest.json')).toBe('https://x.com/cfg');
    expect(addonBaseUrl('https://x.com/manifest.json')).toBe('https://x.com');
    expect(resourceUrl('https://x.com/cfg/manifest.json', 'stream', 'series', 'tt1:2:3')).toBe(
      'https://x.com/cfg/stream/series/tt1%3A2%3A3.json',
    );
  });

  it('maps kinds and video ids', () => {
    expect(stremioType('tv')).toBe('series');
    expect(stremioType('movie')).toBe('movie');
    expect(videoId('tt1')).toBe('tt1');
    expect(videoId('tt1', { season: 2, episode: 5 })).toBe('tt1:2:5');
    expect(imdbIdOf('tt0111161')).toBe('tt0111161');
    expect(imdbIdOf('kitsu:123')).toBeNull();
  });
});

describe('supports', () => {
  it('uses top-level types and idPrefixes for string resources', () => {
    const m = { resources: ['stream'], types: ['movie'], idPrefixes: ['tt'] };
    expect(supports(m, 'stream', 'movie', 'tt1')).toBe(true);
    expect(supports(m, 'stream', 'series', 'tt1')).toBe(false);
    expect(supports(m, 'stream', 'movie', 'kitsu:1')).toBe(false);
    expect(supports(m, 'meta', 'movie', 'tt1')).toBe(false);
  });

  it('honours per-resource overrides', () => {
    const m = {
      resources: ['catalog', { name: 'stream', types: ['series'], idPrefixes: ['tt'] }],
      types: ['movie', 'series'],
    };
    expect(supports(m, 'stream', 'series', 'tt1:1:1')).toBe(true);
    expect(supports(m, 'stream', 'movie', 'tt1')).toBe(false);
  });
});

describe('listableCatalogs', () => {
  it('keeps movie/series catalogs that need no input', () => {
    const addon = {
      resources: ['catalog'],
      catalogs: [
        { type: 'movie', id: 'a', name: 'A' },
        { type: 'series', id: 'b', name: null },
        { type: 'movie', id: 's', name: null, extraRequired: true },
        { type: 'channel', id: 'c', name: null },
      ],
    } as unknown as Addon;
    expect(listableCatalogs(addon).map((c) => c.id)).toEqual(['a', 'b']);
    expect(listableCatalogs({ ...addon, resources: ['stream'] })).toEqual([]);
  });

  it('lists tv catalogs only when asked for', () => {
    const addon = {
      resources: ['catalog'],
      catalogs: [
        { type: 'movie', id: 'a', name: null },
        { type: 'tv', id: 'live', name: 'Live TV' },
        { type: 'tv', id: 'search', name: null, extraRequired: true },
      ],
    } as unknown as Addon;
    expect(listableCatalogs(addon).map((c) => c.id)).toEqual(['a']);
    expect(listableCatalogs(addon, ['tv']).map((c) => c.id)).toEqual(['live']);
    const mf = { ...addon, types: ['tv'], catalogs: [] } as unknown as Addon;
    expect(listableCatalogs(mf, ['tv']).map((c) => c.id)).toEqual(['live_tv']);
  });

  it('leaves out catalogs that list the contents of a debrid account', () => {
    const addon = {
      resources: ['catalog'],
      catalogs: [
        { type: 'movie', id: 'torbox_watchlist_catalog', name: 'TRB Watchlist' },
        { type: 'series', id: 'rd_watchlist', name: null },
        { type: 'movie', id: 'mylib', name: 'My Library' },
        { type: 'movie', id: 'popular', name: 'Popular Movies' },
        { type: 'series', id: 'hdrezka', name: 'Trending series' },
      ],
    } as unknown as Addon;
    expect(listableCatalogs(addon).map((c) => c.id)).toEqual(['popular', 'hdrezka']);
  });
});

describe('parseMetas', () => {
  it('validates, dedupes and limits', () => {
    const metas = parseMetas(
      {
        metas: [
          {
            id: 'tt1',
            type: 'movie',
            name: 'One',
            poster: 'https://p/1.jpg',
            releaseInfo: 2020,
            imdbRating: '7.5',
          },
          { id: 'tt1', name: 'Dup' },
          { id: 'tt2', name: 'Two', poster: 'javascript:x' },
          { name: 'no id' },
          null,
          { id: 'tt3', name: 'Three' },
        ],
      },
      2,
    );
    expect(metas).toEqual([
      {
        id: 'tt1',
        type: 'movie',
        name: 'One',
        poster: 'https://p/1.jpg',
        releaseInfo: '2020',
        imdbRating: 7.5,
      },
      { id: 'tt2', type: '', name: 'Two', poster: null, releaseInfo: null, imdbRating: null },
    ]);
    expect(parseMetas(null)).toEqual([]);
  });
});

describe('parseStreams', () => {
  it('keeps web links and torrents, drops unsafe URLs', () => {
    const streams = parseStreams({
      streams: [
        { url: 'https://cdn/x.mp4', name: 'HD', title: 'Film' },
        { externalUrl: 'https://site/watch', name: 'Site' },
        { ytId: 'dQw4w9WgXcQ', title: 'Trailer' },
        { infoHash: 'abc', name: 'Bad hash' },
        { url: 'javascript:alert(1)' },
        { url: 'magnet:?xt=urn' },
      ],
    });
    expect(streams).toEqual([
      { href: 'https://cdn/x.mp4', kind: 'direct', name: 'HD', title: 'Film' },
      { href: 'https://site/watch', kind: 'external', name: 'Site', title: null },
      {
        href: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        kind: 'external',
        name: null,
        title: 'Trailer',
      },
    ]);
  });
});

describe('torrent streams', () => {
  it('turns infoHash into a magnet link with trackers and a display name', () => {
    const hash = 'A'.repeat(40);
    const [s] = parseStreams({
      streams: [
        {
          infoHash: hash,
          fileIdx: 0,
          name: 'Addon\n1080p',
          title: 'Movie.2020.1080p.mkv\n👤 50',
          sources: ['tracker:udp://tr.example:1337/announce', 'dht:' + hash],
        },
      ],
    });
    expect(s).toEqual({
      href: `magnet:?xt=urn:btih:${'a'.repeat(40)}&dn=Movie.2020.1080p.mkv&tr=${encodeURIComponent('udp://tr.example:1337/announce')}`,
      kind: 'torrent',
      name: 'Addon\n1080p',
      title: 'Movie.2020.1080p.mkv\n👤 50',
      torrent: {
        infoHash: 'a'.repeat(40),
        fileIdx: 0,
        trackers: ['udp://tr.example:1337/announce'],
      },
    });
  });
});
