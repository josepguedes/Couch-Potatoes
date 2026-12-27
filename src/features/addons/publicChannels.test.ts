import { describe, expect, it } from 'vitest';
import { parseM3u } from './publicChannels';

describe('parseM3u', () => {
  it('reads name, logo, address and options, and drops the quality tag', () => {
    const list = [
      '#EXTM3U',
      '#EXTINF:-1 tvg-id="TVI.pt" tvg-logo="https://x.test/tvi.png" group-title="General",TVI (720p) [Not 24/7]',
      '#EXTVLCOPT:http-referrer=https://x.test/',
      'https://stream.test/tvi.m3u8',
      '#EXTINF:-1,Sem logo',
      'http://1.2.3.4:8000/live',
      '#EXTINF:-1,Repetido',
      'https://stream.test/tvi.m3u8',
      '#EXTINF:-1,Sem endereço',
    ].join('\n');
    expect(parseM3u(list)).toEqual([
      {
        id: 'https://stream.test/tvi.m3u8',
        name: 'TVI [Not 24/7]',
        poster: 'https://x.test/tvi.png',
        href: 'https://stream.test/tvi.m3u8',
        height: 720,
        userAgent: undefined,
        referer: 'https://x.test/',
      },
      {
        id: 'http://1.2.3.4:8000/live',
        name: 'Sem logo',
        poster: null,
        href: 'http://1.2.3.4:8000/live',
        height: 0,
        userAgent: undefined,
        referer: undefined,
      },
    ]);
  });

  it('puts the best picture first and reads the user agent', () => {
    const list = [
      '#EXTINF:-1,B (720p)',
      'https://a.test/b.m3u8',
      '#EXTINF:-1 http-user-agent="Mozilla/5.0 X",A (1080p)',
      'https://a.test/a.m3u8',
    ].join('\n');
    const out = parseM3u(list);
    expect(out.map((c) => c.name)).toEqual(['A', 'B']);
    expect(out[0]!.userAgent).toBe('Mozilla/5.0 X');
  });
});
