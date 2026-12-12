import { describe, expect, it } from 'vitest';
import {
  fingerprintOf,
  isPlayable,
  looksLikeErrorClip,
  EXCLUDED,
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
      dubbed: false,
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

describe('the most used source', () => {
  const ctx = {
    bandwidthMbps: 30,
    canPlayHevc: false,
    canPlaySurround: false,
    serverAvailable: true,
  };
  const t = (hash: string, title: string): Candidate => ({
    href: `magnet:?xt=urn:btih:${hash.repeat(40)}`,
    kind: 'torrent',
    name: 'Torrentio',
    title,
    source: 'Torrentio',
    torrent: { infoHash: hash.repeat(40), fileIdx: 0, trackers: [] },
  });
  const order = (list: Candidate[]) => rankStreams(list, ctx).map((s) => s.torrent!.infoHash[0]);

  it('wins among those that play well at the same quality', () => {
    expect(
      order([t('a', '1080p x264 AAC MP4 👤 60 💾 2 GB'), t('b', '1080p x264 👤 900 💾 3 GB')]),
    ).toEqual(['b', 'a']);
  });

  it('does not win when it would play badly', () => {
    expect(
      order([
        t('a', '1080p x264 DTS 👤 900'),
        t('b', '1080p CAM 👤 999'),
        t('c', '1080p x264 👤 20'),
      ]),
    ).toEqual(['c', 'a', 'b']);
  });
});

describe('a source for this viewer and this film', () => {
  const ctx = {
    bandwidthMbps: 30,
    canPlayHevc: false,
    canPlaySurround: false,
    serverAvailable: true,
  };
  const t = (hash: string, title: string, extra: Partial<Candidate> = {}): Candidate => ({
    href: `magnet:?xt=urn:btih:${hash.repeat(40)}`,
    kind: 'torrent',
    name: 'Torrentio',
    title,
    source: 'Torrentio',
    torrent: { infoHash: hash.repeat(40), fileIdx: 0, trackers: [] },
    ...extra,
  });
  const first = (list: Candidate[], over = {}) =>
    rankStreams(list, { ...ctx, ...over })[0]!.torrent!.infoHash[0];

  it('prefers the release that has subtitles in the viewer language, even if less shared', () => {
    const subs = [{ url: 'u', lang: 'por', fileName: 'Movie.2020.1080p.WEB-DL.x264-NTb.srt' }];
    const list = [
      t('a', 'Movie.2020.1080p.WEB-DL.x264-GRP\n👤 900'),
      t('b', 'Movie.2020.1080p.WEB-DL.x264-NTb\n👤 40'),
    ];
    expect(first(list)).toBe('a');
    expect(first(list, { wantedLang: 'pt', subtitles: subs })).toBe('b');
  });

  it('prefers a source that sends the subtitles itself', () => {
    const own = t('b', 'Movie.2020.1080p.WEB-DL.x264-GRP\n👤 10', {
      subtitles: [{ url: 'x', lang: 'por' }],
    });
    const popular = t('a', 'Movie.2020.1080p.WEB-DL.x264-NTb\n👤 500');
    expect(first([popular, own], { wantedLang: 'pt-BR' })).toBe('b');
  });

  it('never trades picture quality for subtitles', () => {
    const subs = [{ url: 'u', lang: 'por', fileName: 'Movie.2020.720p.WEB-DL.x264-NTb.srt' }];
    const list = [
      t('a', 'Movie.2020.1080p.WEB-DL.x264-GRP\n👤 10'),
      t('b', 'Movie.2020.720p.WEB-DL.x264-NTb\n👤 10'),
    ];
    expect(first(list, { wantedLang: 'pt', subtitles: subs })).toBe('a');
  });

  it("leaves out another film's release but keeps a film named like a year", () => {
    const list = [
      t('a', 'Inception.2014.1080p.WEB-DL.x264\n👤 900'),
      t('b', 'Inception.2010.1080p.WEB-DL.x264\n👤 20'),
    ];
    expect(first(list, { year: 2010, names: ['Inception'] })).toBe('b');
    const nineteen = [t('c', '1917.1080p.WEB-DL.x264\n👤 50')];
    const ranked = rankStreams(nineteen, { ...ctx, year: 2019, names: ['1917'] });
    expect(ranked[0]!.score).toBeGreaterThan(EXCLUDED);
    expect(first([...list, ...nineteen], { year: 2019, names: ['1917'] })).toBe('c');
  });

  it('ranks five hundred sources in well under a tenth of a second', () => {
    const many = Array.from({ length: 500 }, (_, i) =>
      t(
        String.fromCharCode(97 + (i % 26)),
        `Movie.2020.${i % 2 ? 1080 : 720}p.WEB-DL.x264-G${i}\n👤 ${i}`,
        {
          href: `magnet:?xt=${i}`,
        },
      ),
    );
    const subs = Array.from({ length: 80 }, (_, i) => ({
      url: `u${i}`,
      lang: 'por',
      fileName: `Movie.2020.1080p.WEB-DL.x264-G${i}.srt`,
    }));
    const started = performance.now();
    rankStreams(many, { ...ctx, wantedLang: 'pt', subtitles: subs, year: 2020, names: ['Movie'] });
    expect(performance.now() - started).toBeLessThan(100);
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

// Streams as Torrentio returns them once a debrid key is configured, with no streaming server.
describe('debrid without a streaming server', () => {
  const noServer: RankContext = {
    bandwidthMbps: 30,
    canPlayHevc: false,
    canPlaySurround: false,
    serverAvailable: false,
    runtimeMin: 120,
  };
  const rd = (name: string, title: string, file: string): Candidate => ({
    href: `https://torrentio.strem.fun/resolve/realdebrid/KEY/${'b'.repeat(40)}/null/0/${file}`,
    kind: 'direct',
    name,
    title,
    source: 'Torrentio',
  });
  const cachedH264 = rd(
    '[RD+] Torrentio\n1080p',
    'The.Matrix.1999.1080p.BluRay.x264.AAC-GRP\n👤 120 💾 2.1 GB ⚙️ YTS',
    'a.mkv',
  );
  const cachedHevc = rd(
    '[RD+] Torrentio\n4k',
    'The.Matrix.1999.2160p.UHD.x265.HDR.DTS-HD\n👤 80 💾 40 GB',
    'b.mkv',
  );
  const uncached = rd(
    '[RD download] Torrentio\n1080p',
    'The.Matrix.1999.1080p.WEB-DL.x264.AAC\n👤 30 💾 3 GB',
    'c.mkv',
  );
  const magnet = torrent('Torrentio\n1080p', 'The.Matrix.1999.1080p.x264\n👤 500 💾 2 GB');

  it('plays a cached H.264 link first and never offers torrents', () => {
    const ranked = rankStreams([magnet, uncached, cachedHevc, cachedH264], noServer);
    expect(ranked[0]!.href).toBe(cachedH264.href);
    expect(isPlayable(ranked.find((s) => s.kind === 'torrent')!)).toBe(false);
  });

  it('puts a link that is not cached yet after a cached one that plays as well', () => {
    const cached720 = rd(
      '[RD+] Torrentio\n720p',
      'The.Matrix.1999.720p.BluRay.x264.AAC\n👤 90 💾 1 GB',
      'd.mkv',
    );
    const ranked = rankStreams([uncached, cached720], noServer);
    expect(ranked.map((s) => s.href)).toEqual([cached720.href, uncached.href]);
  });

  it('tries a cached file first even if it may need conversion; uncached links come last', () => {
    // The player falls through to the next source when a file has no sound or won't decode,
    // but an uncached link can start a download that never finishes.
    const ranked = rankStreams([cachedHevc, uncached], noServer);
    expect(ranked.map((s) => s.href)).toEqual([cachedHevc.href, uncached.href]);
  });

  it('still allows an uncached link as the last resort', () => {
    const [only] = rankStreams([uncached], noServer);
    expect(isPlayable(only!)).toBe(true);
  });
});

describe('dubbed releases', () => {
  const dubbed = (title: string) =>
    parseStreamInfo({ kind: 'torrent', href: '', name: '1080p', title }).dubbed;

  it('spots dubs and dual-audio releases', () => {
    expect(dubbed('Filme.2020.1080p.BluRay.DUAL.AUDIO.x264')).toBe(true);
    expect(dubbed('Filme 2020 1080p Dublado PT-BR')).toBe(true);
    expect(dubbed('The.Movie.2020.1080p.Dubbed.x264')).toBe(true);
    expect(dubbed('The.Movie.2020.MULTi.Audio.1080p')).toBe(true);
  });

  it('leaves normal releases alone', () => {
    expect(dubbed('The.Matrix.1999.1080p.BluRay.x264.AAC-YTS')).toBe(false);
    expect(dubbed('The.Movie.2020.1080p.WEB-DL.MULTi.Subs.x264')).toBe(false);
  });

  it('ranks the original-audio release above a dub that is otherwise better', () => {
    const original = direct('1080p', 'Movie.2020.720p.BluRay.x264.AAC', 'orig');
    const dub = direct('1080p', 'Movie.2020.1080p.BluRay.x264.AAC.Dual.Audio', 'dub');
    const ranked = rankStreams([dub, original], { ...ctx, serverAvailable: false });
    expect(ranked[0]!.href).toBe(original.href);
  });
});

describe('debrid error clips', () => {
  const resolve =
    'https://torrentio.strem.fun/resolve/torbox/KEY/' + 'c'.repeat(40) + '/null/0/file.mkv';

  it('spots the short clip a debrid service plays instead of the film', () => {
    expect(looksLikeErrorClip(30, 120, resolve)).toBe(true);
    expect(looksLikeErrorClip(30, null, resolve)).toBe(true);
    expect(looksLikeErrorClip(100, 120, 'https://cdn/x.mp4')).toBe(true);
  });

  it('leaves real films, short runtimes and unknown durations alone', () => {
    expect(looksLikeErrorClip(7200, 120, resolve)).toBe(false);
    expect(looksLikeErrorClip(90, 8, 'https://cdn/short.mp4')).toBe(false);
    expect(looksLikeErrorClip(NaN, 120, resolve)).toBe(false);
    expect(looksLikeErrorClip(Infinity, 120, resolve)).toBe(false);
  });

  it('ranks a link that is not cached yet below torrents on the server', () => {
    const uncachedRd: Candidate = {
      href: resolve,
      kind: 'direct',
      name: '[TB download] Torrentio\n1080p',
      title: 'Movie.2020.1080p.WEB-DL.x264.AAC',
      source: 'Torrentio',
    };
    const t = torrent('Torrentio\n1080p', 'Movie.2020.1080p.WEB-DL.x264.AAC\n👤 80 💾 2 GB');
    const ranked = rankStreams([uncachedRd, t], { ...ctx, serverAvailable: true });
    expect(ranked[0]!.kind).toBe('torrent');
  });
});

describe('keeping the same source across episodes', () => {
  const from = (source: string, title: string, href: string): Candidate => ({
    href: `https://cdn/${href}`,
    kind: 'direct',
    name: '1080p',
    title,
    source,
  });
  const ep1 = from('Torrentio', 'Show.S01E01.1080p.WEB-DL.x264-NTb\n👤 50', 'e1');
  const fp = fingerprintOf(ep1, parseStreamInfo(ep1));

  it('reads the addon, the quality and the release group', () => {
    expect(fp).toEqual({ source: 'Torrentio', res: 1080, group: 'ntb' });
    const yts = from('Torrentio', 'Movie 1080p\n👤 9 💾 2 GB ⚙️ YTS', 'y');
    expect(fingerprintOf(yts, parseStreamInfo(yts)).group).toBe('yts');
  });

  it('prefers the same group at the same quality in the next episode', () => {
    const sameGroup = from('Torrentio', 'Show.S01E02.1080p.WEB-DL.x264-NTb\n👤 5', 'a');
    const otherGroup = from('Torrentio', 'Show.S01E02.1080p.WEB-DL.x264-GRP\n👤 400', 'b');
    const ranked = rankStreams([otherGroup, sameGroup], { ...ctx, fingerprint: fp });
    expect(ranked[0]!.href).toBe(sameGroup.href);
  });

  it('moves to another source when the same one does not exist', () => {
    const other = from('Torrentio', 'Show.S01E02.1080p.WEB-DL.x264-GRP\n👤 400', 'b');
    const ranked = rankStreams([other], { ...ctx, fingerprint: fp });
    expect(ranked).toHaveLength(1);
    expect(isPlayable(ranked[0]!)).toBe(true);
  });

  it('does not trade the picture quality for the same group', () => {
    const lowQuality = {
      ...from('Torrentio', 'Show.S01E02.480p.WEB-DL.x264-NTb', 'c'),
      name: '480p',
    };
    const goodOther = from('Torrentio', 'Show.S01E02.1080p.WEB-DL.x264-GRP', 'd');
    const ranked = rankStreams([lowQuality, goodOther], { ...ctx, fingerprint: fp });
    expect(ranked[0]!.href).toBe(goodOther.href);
  });
});

describe('debrid links are never raced or probed', () => {
  const rdLink = (n: number): Candidate => ({
    href: `https://torrentio.strem.fun/resolve/torbox/KEY/${String(n).repeat(40).slice(0, 40)}/null/0/f${n}.mp4`,
    kind: 'direct',
    name: '[TB+] Torrentio\n1080p',
    title: `Movie.2026.1080p.WEBRip.x264.AAC-GRP${n}\n👤 50`,
    source: 'Torrentio',
  });
  const noServer: RankContext = {
    bandwidthMbps: 30,
    canPlayHevc: false,
    canPlaySurround: false,
    serverAvailable: false,
    runtimeMin: 120,
  };

  it('races only the best one, so only one torrent is added to the account', () => {
    const ranked = rankStreams([rdLink(1), rdLink(2), rdLink(3)], noServer);
    expect(raceGroup(ranked, ranked[0]!)).toHaveLength(1);
  });

  it('still races ordinary direct links', () => {
    const a = direct('1080p', 'Movie.2026.1080p.x264.AAC', 'a');
    const b = direct('1080p', 'Movie.2026.1080p.x264.AAC', 'b');
    const ranked = rankStreams([a, b], noServer);
    expect(raceGroup(ranked, ranked[0]!).length).toBeGreaterThan(1);
  });
});
