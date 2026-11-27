import { describe, expect, it } from 'vitest';
import {
  isPlayable,
  maxResolutionFor,
  parseStreamInfo,
  scoreStream,
  raceGroup,
  rankStreams,
  streamLabel,
  type Candidate,
  type RankContext,
} from './ranking';

const torrent = (name: string, title: string, href = name): Candidate => ({
  href,
  kind: 'torrent',
  name,
  title,
  source: 'Addon',
  torrent: { infoHash: 'a'.repeat(40), fileIdx: 0, trackers: [] },
});
const direct = (name: string, title: string, href = name): Candidate => ({
  href: `https://cdn/${href}`,
  kind: 'direct',
  name,
  title,
  source: 'Addon',
});

const ctx: RankContext = {
  bandwidthMbps: 20,
  canPlayHevc: false,
  canPlaySurround: false,
  serverAvailable: true,
  runtimeMin: 120,
};

describe('audio', () => {
  const ctx = {
    bandwidthMbps: 30,
    canPlayHevc: true,
    canPlaySurround: true,
    serverAvailable: false,
  };
  const score = (title: string) =>
    scoreStream(
      { kind: 'direct', href: title, name: '1080p', title, source: 'x' },
      parseStreamInfo({ kind: 'direct', href: '', name: '1080p', title }),
      ctx,
    );

  it('puts DTS / TrueHD below playable audio even when AC3 plays', () => {
    expect(score('Movie 1080p x264 DTS-HD MA')).toBeLessThan(score('Movie 1080p x264 DD5.1') - 200);
    expect(score('Movie 1080p x264 TrueHD Atmos')).toBeLessThan(score('Movie 1080p x264 AAC'));
  });
  it('prefers AAC stereo', () => {
    expect(score('Movie 1080p x264 AAC 2.0')).toBeGreaterThan(score('Movie 1080p x264'));
  });
});

describe('parseStreamInfo', () => {
  it('reads resolution, codecs, audio, size and seeders', () => {
    const info = parseStreamInfo({
      kind: 'torrent',
      href: '',
      name: 'Torrentio\n1080p',
      title: 'Movie.2020.1080p.WEB-DL.x265.DDP5.1\n👤 87 💾 2.4 GB',
    });
    expect(info).toMatchObject({
      res: 1080,
      hevc: true,
      h264: false,
      surroundAudio: true,
      seeders: 87,
      sizeGB: 2.4,
      cached: false,
    });
  });

  it('spots cached debrid links, 4K/HDR and cam rips', () => {
    expect(
      parseStreamInfo({ kind: 'direct', href: '', name: '[RD+] 4K', title: 'HDR DV' }),
    ).toMatchObject({
      res: 2160,
      hdr: true,
      cached: true,
    });
    expect(
      parseStreamInfo({ kind: 'torrent', href: '', name: 'x', title: 'Film HDCAM 720p' })
        .lowQualitySource,
    ).toBe(true);
    expect(
      parseStreamInfo({ kind: 'torrent', href: '', name: 'x', title: '700 MB' }).sizeGB,
    ).toBeCloseTo(0.68, 2);
  });
});

describe('rankStreams', () => {
  it('prefers a browser-friendly 1080p over HEVC, HDR, cam and dead torrents', () => {
    const ranked = rankStreams(
      [
        torrent('hevc', '1080p x265 DDP5.1 👤 500 💾 3 GB'),
        torrent('cam', 'HDCAM 1080p x264 👤 900'),
        torrent('dead', '1080p x264 AAC 👤 0'),
        torrent('good', '1080p WEB x264 AAC 👤 60 💾 2 GB'),
        torrent('4k', '2160p HDR x265 👤 300 💾 20 GB'),
      ],
      ctx,
    );
    expect(ranked.map((r) => r.name).slice(0, 2)).toEqual(['good', 'hevc']);
    expect(
      ranked
        .slice(2)
        .map((r) => r.name)
        .sort(),
    ).toEqual(['4k', 'cam', 'dead']);
  });

  it('prefers direct and cached links over torrents', () => {
    const ranked = rankStreams(
      [torrent('t', '1080p x264 👤 300'), direct('d', '1080p x264 ⚡')],
      ctx,
    );
    expect(ranked[0]!.kind).toBe('direct');
  });

  it('excludes torrents without a streaming server and recently failed links', () => {
    const ranked = rankStreams([torrent('t', '1080p'), direct('d', '720p', 'd')], {
      ...ctx,
      serverAvailable: false,
      failed: new Set(['https://cdn/d']),
    });
    expect(ranked.filter(isPlayable)).toEqual([]);
  });

  it('lowers quality on slow connections', () => {
    expect(maxResolutionFor(3)).toBe(720);
    const ranked = rankStreams(
      [direct('1080', '1080p x264 💾 4 GB'), direct('720', '720p x264 💾 1 GB')],
      { ...ctx, bandwidthMbps: 3 },
    );
    expect(ranked[0]!.name).toBe('720');
  });

  it('remembers what worked and keeps the same release across episodes', () => {
    const a = direct('a', '1080p x264');
    const b = { ...direct('b', '1080p x264'), bingeGroup: 'grp' };
    expect(rankStreams([a, b], { ...ctx, preferredHref: a.href })[0]!.name).toBe('a');
    expect(rankStreams([a, b], { ...ctx, bingeGroup: 'grp' })[0]!.name).toBe('b');
  });

  it('labels streams', () => {
    expect(
      streamLabel(
        parseStreamInfo({ kind: 'direct', href: '', name: '1080p x264', title: '💾 2 GB ⚡' }),
      ),
    ).toBe('1080p · H.264 · 2.0 GB · ⚡');
  });
});

describe('raceGroup', () => {
  const ctx = {
    bandwidthMbps: 30,
    canPlayHevc: false,
    canPlaySurround: false,
    serverAvailable: true,
  };
  const torrent = (hash: string, title: string): Candidate => ({
    href: `magnet:?xt=urn:btih:${hash}`,
    kind: 'torrent',
    name: 'Torrentio',
    title,
    source: 'Torrentio',
    torrent: { infoHash: hash, fileIdx: 0, trackers: [] },
  });

  it('races close torrents of the same quality, not worse ones', () => {
    const ranked = rankStreams(
      [
        torrent('a'.repeat(40), '1080p x264 AAC 👤 200 💾 2 GB'),
        torrent('b'.repeat(40), '1080p x264 AAC 👤 150 💾 2.2 GB'),
        torrent('c'.repeat(40), '720p x264 👤 500'),
        torrent('d'.repeat(40), '1080p CAM 👤 900'),
      ],
      ctx,
    );
    const group = raceGroup(ranked, ranked[0]!);
    expect(group.map((s) => s.torrent!.infoHash[0])).toEqual(['a', 'b']);
  });

  it('skips streams already tried', () => {
    const ranked = rankStreams(
      [torrent('a'.repeat(40), '1080p 👤 200'), torrent('b'.repeat(40), '1080p 👤 190')],
      ctx,
    );
    expect(raceGroup(ranked, ranked[0]!, new Set([ranked[1]!.href]))).toHaveLength(1);
  });
});
