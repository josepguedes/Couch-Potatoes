import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  checkServer,
  getServerUrl,
  isValidServerUrl,
  needsConversion,
  StreamingServerError,
  torrentStreamUrl,
  transcodeUrl,
  type MediaInfo,
} from './streamingServer';

const memoryStorage = () => {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
};

describe('server URLs', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('validates addresses', () => {
    expect(isValidServerUrl('http://127.0.0.1:8790')).toBe(true);
    expect(isValidServerUrl('https://stream.example.com')).toBe(true);
    expect(isValidServerUrl('ftp://x')).toBe(false);
    expect(isValidServerUrl('nope')).toBe(false);
  });

  it('defaults to our own server and ignores a saved Stremio address', () => {
    vi.stubGlobal('localStorage', memoryStorage());
    expect(getServerUrl()).toBe('http://127.0.0.1:8790');
    localStorage.setItem('cp.streamingServer', 'http://127.0.0.1:11470');
    expect(getServerUrl()).toBe('http://127.0.0.1:8790');
    localStorage.setItem('cp.streamingServer', 'https://stream.example.com');
    expect(getServerUrl()).toBe('https://stream.example.com');
  });

  it('only accepts the Couch Potatoes server as available', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(Response.json({ name: 'couch-potatoes-streaming' })),
    );
    expect(await checkServer('http://s:1')).toBe(true);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ values: {} })));
    expect(await checkServer('http://s:1')).toBe(false);
  });

  it('opens the torrent and returns the file URL with its codecs', async () => {
    const media = { container: 'matroska,webm', durationSec: 60, video: null, audio: [] };
    const fetchMock = vi.fn().mockResolvedValue(
      Response.json({
        streamPath: '/torrents/abc/files/1/stream',
        file: { name: 'b.mkv' },
        media,
      }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const res = await torrentStreamUrl(
      'http://s:1/',
      { infoHash: 'abc', fileIdx: null, trackers: ['udp://t:1'] },
      undefined,
      'b.mkv',
    );
    expect(res).toEqual({
      url: 'http://s:1/torrents/abc/files/1/stream',
      fileName: 'b.mkv',
      media,
    });
    const [calledUrl, init] = fetchMock.mock.calls[0]!;
    expect(calledUrl).toBe('http://s:1/torrents');
    expect(JSON.parse(init.body)).toEqual({
      infoHash: 'abc',
      fileIdx: null,
      trackers: ['udp://t:1'],
      filename: 'b.mkv',
    });
  });

  it('surfaces the server error code', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          Response.json({ error: 'metadata_timeout', message: 'No peers' }, { status: 504 }),
        ),
    );
    const err = await torrentStreamUrl('http://s:1', {
      infoHash: 'abc',
      fileIdx: 0,
      trackers: [],
    }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(StreamingServerError);
    expect((err as StreamingServerError).code).toBe('metadata_timeout');
  });

  it('builds an HLS conversion URL', () => {
    const url = new URL(transcodeUrl('http://s:1', 'http://s:1/torrents/abc/files/1/stream'));
    expect(url.pathname).toBe('/hls/master.m3u8');
    expect(url.searchParams.get('src')).toBe('http://s:1/torrents/abc/files/1/stream');
  });
});

describe('needsConversion', () => {
  const chrome = { canPlayHevc: false, canPlaySurround: false, canPlayMatroska: true };
  const safari = { canPlayHevc: true, canPlaySurround: true, canPlayMatroska: false };
  const file = (
    container: string,
    video: string,
    audio: string,
    pixFmt = 'yuv420p',
  ): MediaInfo => ({
    container,
    durationSec: 100,
    video: { codec: video, pixFmt, width: 1920, height: 1080 },
    audio: [{ codec: audio, channels: 2 }],
  });
  const MP4 = 'mov,mp4,m4a,3gp,3g2,mj2';
  const MKV = 'matroska,webm';

  it('plays web-friendly files directly', () => {
    expect(needsConversion(file(MP4, 'h264', 'aac'), chrome)).toBe(false);
    expect(needsConversion(file(MKV, 'h264', 'aac'), chrome)).toBe(false);
    expect(needsConversion(null, chrome)).toBe(false);
  });
  it('converts audio, video or containers the browser lacks', () => {
    expect(needsConversion(file(MKV, 'h264', 'ac3'), chrome)).toBe(true);
    expect(needsConversion(file(MKV, 'h264', 'dts'), chrome)).toBe(true);
    expect(needsConversion(file(MKV, 'hevc', 'aac'), chrome)).toBe(true);
    expect(needsConversion(file(MKV, 'h264', 'aac', 'yuv420p10le'), chrome)).toBe(true);
    expect(needsConversion(file('avi', 'mpeg4', 'mp3'), chrome)).toBe(true);
    expect(needsConversion(file(MKV, 'h264', 'aac'), safari)).toBe(true);
  });
  it('lets capable browsers play HEVC and AC3 in MP4', () => {
    expect(needsConversion(file(MP4, 'hevc', 'ac3', 'yuv420p10le'), safari)).toBe(false);
  });
});
