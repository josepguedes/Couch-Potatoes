import { describe, expect, it } from 'vitest';
import { clusterTicks, isCluster, parseHead, timeSec } from './ebml';
import { parseProbe } from './ffmpeg';
import { deviceSrc, isDeviceServer, parseDeviceSrc, DEVICE_SERVER } from './index';
import { boxes, codecString } from './mp4';

/** An EBML element: id bytes, a one-byte size, then the data. */
const el = (id: number[], data: number[]) => [...id, 0x80 | data.length, ...data];
const u = (n: number, bytes: number) =>
  Array.from({ length: bytes }, (_, i) => (n / 256 ** (bytes - 1 - i)) & 255);

describe('Matroska head', () => {
  const info = el(
    [0x15, 0x49, 0xa9, 0x66],
    [
      ...el([0x2a, 0xd7, 0xb1], u(1_000_000, 3)),
      ...el([0x44, 0x89], [0x40, 0x59, 0, 0, 0, 0, 0, 0]),
    ],
  );
  const cluster = el([0x1f, 0x43, 0xb6, 0x75], el([0xe7], u(12_345, 2)));
  const file = Uint8Array.from([
    ...el([0x1a, 0x45, 0xdf, 0xa3], [0x42, 0x82, 0x84, 0x77, 0x65, 0x62, 0x6d]),
    // segment of unknown size
    0x18,
    0x53,
    0x80,
    0x67,
    0x01,
    0xff,
    0xff,
    0xff,
    0xff,
    0xff,
    0xff,
    0xff,
    ...info,
    ...cluster,
    ...cluster,
  ]);

  it('reads the time scale, the duration and where the first piece starts', () => {
    const head = parseHead(file);
    expect(head.scale).toBe(1_000_000);
    expect(head.duration).toBe(100);
    expect(head.firstCluster).toBe(file.length - 2 * cluster.length);
  });

  it('recognises a cluster and reads its time', () => {
    const head = parseHead(file);
    expect(isCluster(file, head.firstCluster)).toBe(true);
    expect(isCluster(file, head.firstCluster + 1)).toBe(false);
    expect(timeSec(head, clusterTicks(file, head.firstCluster))).toBeCloseTo(12.345);
  });

  it('also in the files of ffmpeg, which have a checksum before the time', () => {
    const summed = Uint8Array.from([
      ...el([0x1f, 0x43, 0xb6, 0x75], [...el([0xbf], [1, 2, 3, 4]), ...el([0xe7], u(12_345, 2))]),
    ]);
    expect(isCluster(summed, 0)).toBe(true);
    expect(clusterTicks(summed, 0)).toBe(12_345);
  });

  it('refuses a file that is not Matroska', () => {
    expect(() => parseHead(new Uint8Array(64))).toThrow();
  });
});

describe('what ffmpeg says about a file', () => {
  const log = [
    "Input #0, matroska,webm, from 'probe.mkv':",
    '  Stream #0:0: Video: h264 (High), yuv420p(tv, bt709, progressive), 1920x1080 [SAR 1:1 DAR 16:9], 23.98 fps, 23.98 tbr',
    '  Stream #0:1(rus): Audio: ac3, 48000 Hz, stereo, fltp, 192 kb/s (default)',
    '  Stream #0:2(eng): Audio: eac3, 48000 Hz, 5.1(side), fltp, 640 kb/s',
    '  Stream #0:3(eng): Subtitle: subrip (default)',
    '  Stream #0:4(por): Subtitle: subrip (forced)',
    '  Stream #0:5(eng): Subtitle: hdmv_pgs_subtitle',
  ].join('\n');
  const media = parseProbe(log, 1361);

  it('finds the video', () => {
    expect(media.video).toMatchObject({
      codec: 'h264',
      pixFmt: 'yuv420p',
      width: 1920,
      height: 1080,
    });
    expect(media.video?.fps).toBeCloseTo(23.98);
    expect(media.durationSec).toBe(1361);
  });

  it('lists the audio tracks with their language and channels', () => {
    expect(media.audio).toEqual([
      { codec: 'ac3', channels: 2, lang: 'rus' },
      { codec: 'eac3', channels: 6, lang: 'eng' },
    ]);
  });

  it('lists the subtitle tracks, marking the forced one', () => {
    expect(media.subtitles?.map((s) => [s.index, s.lang, s.codec, s.forced])).toEqual([
      [3, 'eng', 'subrip', false],
      [4, 'por', 'subrip', true],
      [5, 'eng', 'hdmv_pgs_subtitle', false],
    ]);
  });

  it('reads HEVC 10-bit', () => {
    const m = parseProbe(
      '  Stream #0:0: Video: hevc (Main 10), yuv420p10le(tv, bt2020nc/bt2020/smpte2084), 3840x2076, 24 fps',
      null,
    );
    expect(m.video).toMatchObject({ codec: 'hevc', pixFmt: 'yuv420p10le', width: 3840 });
  });
});

describe('MP4 pieces', () => {
  const box = (type: string, data: number[]) => [
    ...u(8 + data.length, 4),
    ...[...type].map((c) => c.charCodeAt(0)),
    ...data,
  ];

  it('finds the boxes', () => {
    const file = Uint8Array.from([
      ...box('ftyp', [1, 2, 3, 4]),
      ...box('moov', [9]),
      ...box('moof', []),
    ]);
    expect(boxes(file).map((b) => b.type)).toEqual(['ftyp', 'moov', 'moof']);
  });

  it('names the codecs of an H.264 + AAC init segment', () => {
    // "avcC" followed by version, profile (High), compatibility, level 4.0
    const init = Uint8Array.from([
      ...box('moov', [
        ...[...'avcC'].map((c) => c.charCodeAt(0)),
        1,
        0x64,
        0x00,
        0x28,
        ...[...'mp4a'].map((c) => c.charCodeAt(0)),
      ]),
    ]);
    expect(codecString(init)).toBe('avc1.640028,mp4a.40.2');
  });
});

describe('the device standing in for a streaming server', () => {
  it('has its own address, which no real server has', () => {
    expect(isDeviceServer(DEVICE_SERVER)).toBe(true);
    expect(isDeviceServer('http://127.0.0.1:8790')).toBe(false);
  });

  it('carries the audio track and the link in the source it hands the player', () => {
    const url = 'https://cdn.example/file.mkv?token=a:b';
    expect(parseDeviceSrc(deviceSrc(url, 2))).toEqual({ url, audio: 2 });
    expect(parseDeviceSrc(url)).toBeNull();
  });
});
