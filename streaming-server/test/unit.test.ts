import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { normalizeInfoHash, pickFile } from '../src/engine.ts';
import { StreamError } from '../src/errors.ts';
import { movieHash } from '../src/hash.ts';
import { parseRange } from '../src/http.ts';
import {
  mimeOf,
  parseFfmpegInfo,
  parseSubtitleTracks,
  timingTrack,
  type MediaInfo,
} from '../src/media.ts';

describe('parseRange', () => {
  it('reads open, closed and suffix ranges', () => {
    assert.deepEqual(parseRange('bytes=0-', 100), { start: 0, end: 99 });
    assert.deepEqual(parseRange('bytes=10-19', 100), { start: 10, end: 19 });
    assert.deepEqual(parseRange('bytes=90-500', 100), { start: 90, end: 99 });
    assert.deepEqual(parseRange('bytes=-10', 100), { start: 90, end: 99 });
  });
  it('ignores missing or unsupported headers', () => {
    assert.equal(parseRange(undefined, 100), null);
    assert.equal(parseRange('bytes=0-1,5-6', 100), null);
    assert.equal(parseRange('items=1-2', 100), null);
  });
  it('rejects ranges past the end', () => {
    assert.throws(
      () => parseRange('bytes=100-', 100),
      (e: unknown) => e instanceof StreamError && e.status === 416,
    );
    assert.throws(() => parseRange('bytes=50-10', 100), StreamError);
  });
});

describe('normalizeInfoHash', () => {
  it('accepts hex in any case and base32', () => {
    assert.equal(normalizeInfoHash('A'.repeat(40)), 'a'.repeat(40));
    // base32 of 20 zero bytes is 32 × "a"
    assert.equal(normalizeInfoHash('a'.repeat(32)), '0'.repeat(40));
  });
  it('rejects anything else', () => {
    for (const v of ['abc', 'g'.repeat(40), 42, null, '../etc/passwd'])
      assert.equal(normalizeInfoHash(v), null);
  });
});

describe('pickFile', () => {
  const files = [
    { name: 'sample.mkv', path: 'x/sample.mkv', length: 10 },
    { name: 'Movie.2020.mkv', path: 'x/Movie.2020.mkv', length: 1000 },
    { name: 'readme.txt', path: 'x/readme.txt', length: 5000 },
  ];
  it("uses Torrentio's fileIdx when it points at a video", () =>
    assert.equal(pickFile(files, 0), 0));
  it('falls back to the filename hint, then the biggest video', () => {
    assert.equal(pickFile(files, 2, 'sample.mkv'), 0);
    assert.equal(pickFile(files, 9), 1);
    assert.equal(pickFile(files, null), 1);
  });
  it('returns -1 without any video', () => assert.equal(pickFile([files[2]!], null), -1));
});

describe('parseFfmpegInfo', () => {
  it('reads an MKV with H.264 + AC3', () => {
    const info = parseFfmpegInfo(`Input #0, matroska,webm, from 'http://x/stream':
  Metadata:
    title           : Something
  Duration: 01:42:07.52, start: 0.000000, bitrate: 5123 kb/s
  Stream #0:0(eng): Video: h264 (High), yuv420p(tv, bt709, progressive), 1920x800 [SAR 1:1 DAR 12:5], 23.98 fps, 23.98 tbr, 1k tbn (default)
  Stream #0:1(eng): Audio: ac3, 48000 Hz, 5.1(side), fltp, 640 kb/s (default)
  Stream #0:2(por): Subtitle: subrip
At least one output file must be specified`);
    assert.deepEqual(info, {
      container: 'matroska,webm',
      durationSec: 6127.52,
      video: { codec: 'h264', pixFmt: 'yuv420p', width: 1920, height: 800, fps: 23.98 },
      audio: [{ codec: 'ac3', channels: 6, lang: 'eng' }],
      subtitles: [{ index: 2, lang: 'por', codec: 'subrip', title: null, forced: false }],
    });
  });
  it('reads 10-bit HEVC in MP4 and skips cover art', () => {
    const info = parseFfmpegInfo(`Input #0, mov,mp4,m4a,3gp,3g2,mj2, from 'x':
  Duration: 00:10:34.60, start: 0.000000, bitrate: 3481 kb/s
  Stream #0:0[0x1](und): Video: hevc (Main 10) (hvc1 / 0x31637668), yuv420p10le(tv), 3840x2160, 2000 kb/s, 24 fps
  Stream #0:1[0x2](und): Audio: aac (LC) (mp4a / 0x6134706D), 48000 Hz, stereo, fltp, 128 kb/s (default)
  Stream #0:2[0x3]: Video: mjpeg (Baseline), yuvj420p(pc), 600x600, 90k tbn (attached pic)`);
    assert.equal(info?.video?.codec, 'hevc');
    assert.equal(info?.video?.pixFmt, 'yuv420p10le');
    assert.deepEqual(info?.audio, [{ codec: 'aac', channels: 2, lang: null }]);
  });
  it('reads the output Windows gives, with \\r\\n line ends', () => {
    const stderr = [
      "Input #0, matroska,webm, from 'x.mkv':",
      '  Duration: 00:45:00.00, start: 0.000000, bitrate: 3000 kb/s',
      '  Stream #0:0: Video: hevc (Main), yuv420p(tv), 1920x1080, 24 fps',
      '  Stream #0:1(eng): Audio: eac3, 48000 Hz, 5.1(side), fltp',
      '  Stream #0:2(por): Subtitle: subrip',
      '      title           : Português',
    ].join('\r\n');
    const info = parseFfmpegInfo(stderr);
    assert.equal(info?.video?.codec, 'hevc');
    assert.equal(info?.video?.width, 1920);
    assert.deepEqual(info?.audio, [{ codec: 'eac3', channels: 6, lang: 'eng' }]);
    assert.equal(info?.subtitles[0]?.title, 'Português');
  });
  it('returns null when ffmpeg could not open the input', () => {
    assert.equal(parseFfmpegInfo('http://x: Server returned 404 Not Found'), null);
  });
});

describe('mimeOf', () => {
  it('maps video extensions', () => {
    assert.equal(mimeOf('a.MP4'), 'video/mp4');
    assert.equal(mimeOf('a.mkv'), 'video/x-matroska');
    assert.equal(mimeOf('a.bin'), 'application/octet-stream');
  });
});

describe('parseSubtitleTracks', () => {
  it('lists text subtitle tracks with language, title and forced flag', () => {
    const stderr = [
      "Input #0, matroska,webm, from 'x.mkv':",
      '  Duration: 01:00:00.00, start: 0.000000, bitrate: 1 kb/s',
      '  Stream #0:0: Video: h264 (High), yuv420p, 1920x1080',
      '  Stream #0:1(eng): Audio: ac3, 48000 Hz, 5.1(side), fltp, 384 kb/s',
      '  Stream #0:2(por): Subtitle: subrip (default)',
      '    Metadata:',
      '      title           : Português',
      '  Stream #0:3[0x4](eng): Subtitle: ass (forced)',
      '  Stream #0:4(eng): Subtitle: hdmv_pgs_subtitle',
      '  Stream #0:5: Subtitle: mov_text',
    ].join('\n');
    assert.deepEqual(parseSubtitleTracks(stderr), [
      { index: 2, lang: 'por', codec: 'subrip', title: 'Português', forced: false },
      { index: 3, lang: 'eng', codec: 'ass', title: null, forced: true },
      { index: 5, lang: 'und', codec: 'mov_text', title: null, forced: false },
    ]);
    assert.equal(parseFfmpegInfo(stderr)?.subtitles.length, 3);
  });
});

describe('movieHash', () => {
  it('sums size and little-endian words of head and tail', () => {
    const head = Buffer.alloc(65536);
    const tail = Buffer.alloc(65536);
    head.writeBigUInt64LE(1n, 0);
    tail.writeBigUInt64LE(2n, 8);
    assert.equal(movieHash(131072, head, tail), (131072n + 3n).toString(16).padStart(16, '0'));
  });
  it('wraps at 64 bits', () => {
    const head = Buffer.alloc(65536);
    head.writeBigUInt64LE((1n << 64n) - 1n, 0);
    assert.equal(movieHash(1, head, Buffer.alloc(65536)), '0000000000000000');
  });
});

describe('audio track languages', () => {
  it('reads the language of every audio track, in file order', () => {
    const info = parseFfmpegInfo(
      [
        "Input #0, matroska,webm, from 'x.mkv':",
        '  Duration: 01:30:00.00, start: 0.000000, bitrate: 5000 kb/s',
        '  Stream #0:0: Video: h264 (High), yuv420p, 1920x1080',
        '  Stream #0:1(por): Audio: ac3, 48000 Hz, 5.1(side), fltp, 384 kb/s (default)',
        '  Stream #0:2(eng): Audio: eac3, 48000 Hz, 5.1(side), fltp, 640 kb/s',
        '  Stream #0:3[0x4](jpn): Audio: aac, 48000 Hz, stereo, fltp',
      ].join('\n'),
    );
    assert.deepEqual(
      info?.audio.map((a) => a.lang),
      ['por', 'eng', 'jpn'],
    );
  });
});

describe('timingTrack', () => {
  const track = (index: number, lang: string, title: string | null = null, forced = false) => ({
    index,
    lang,
    codec: 'subrip',
    title,
    forced,
  });
  const info = (subtitles: ReturnType<typeof track>[]) =>
    ({
      audio: [
        { codec: 'ac3', channels: 2, lang: 'rus' },
        { codec: 'eac3', channels: 2, lang: 'eng' },
      ],
      subtitles,
    }) as unknown as MediaInfo;
  it('skips a forced track only its title gives away', () => {
    assert.equal(timingTrack(info([track(3, 'rus', 'Forced'), track(4, 'eng')]), 0)?.index, 4);
  });
  it('prefers the language spoken, then English', () => {
    const all = [track(2, 'fre'), track(3, 'eng'), track(4, 'rus')];
    assert.equal(timingTrack(info(all), 0)?.index, 4);
    assert.equal(timingTrack(info(all), 1)?.index, 3);
  });
  it('is null with nothing usable', () => {
    assert.equal(timingTrack(info([track(3, 'eng', null, true)])), null);
  });
});
