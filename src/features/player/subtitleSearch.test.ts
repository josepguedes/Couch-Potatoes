import { describe, expect, it, vi } from 'vitest';
import { searchSubtitles, uniqueSubtitles } from './subtitleSearch';

const A = 'https://a.example/manifest.json';
const B = 'https://b.example/manifest.json';
const reply = (...urls: string[]) => ({ subtitles: urls.map((url) => ({ url, lang: 'eng' })) });

describe('searchSubtitles', () => {
  it('repeats a failed request and keeps what the second try returns', async () => {
    let calls = 0;
    const get = vi.fn(async () => {
      if (++calls === 1) throw new Error('boom');
      return reply('https://s/1.srt');
    });
    const { subs, reports } = await searchSubtitles([A], 'movie', 'tt1', null, {
      get,
      backoffMs: 0,
    });
    expect(subs.map((s) => s.url)).toEqual(['https://s/1.srt']);
    expect(reports[0]).toMatchObject({ requests: 2, count: 1, error: null });
  });

  it('reports an addon that always fails without hiding the others', async () => {
    const get = async (url: string) => {
      if (url.startsWith('https://a.example')) throw new Error('down');
      return reply('https://s/b.srt');
    };
    const { subs, reports } = await searchSubtitles([A, B], 'movie', 'tt1', null, {
      get,
      retries: 1,
      backoffMs: 0,
    });
    expect(subs).toHaveLength(1);
    expect(reports.find((r) => r.url === A)).toMatchObject({ count: 0, error: 'down' });
    expect(reports.find((r) => r.url === B)?.error).toBeNull();
  });

  it('asks matched and plain when a file is known, matched entries first, no repeats', async () => {
    const seen: string[] = [];
    const get = async (url: string) => {
      seen.push(url);
      return url.includes('videoHash')
        ? { subtitles: [{ url: 'https://s/x.srt', lang: 'por', m: 'h' }] }
        : reply('https://s/x.srt', 'https://s/y.srt');
    };
    const { subs } = await searchSubtitles([A], 'movie', 'tt1', { hash: 'abc' }, { get });
    expect(seen).toHaveLength(2);
    expect(subs.map((s) => s.url)).toEqual(['https://s/x.srt', 'https://s/y.srt']);
    expect(subs[0]!.match).toBe('hash');
  });

  it('does not ask twice without a file to match', async () => {
    const get = vi.fn(async () => reply());
    await searchSubtitles([A], 'movie', 'tt1', { hash: null, size: null }, { get });
    expect(get).toHaveBeenCalledTimes(1);
  });
});

describe('uniqueSubtitles', () => {
  it('keeps the first of equal links', () => {
    const list = uniqueSubtitles([
      { url: 'u', lang: 'en' },
      { url: 'u', lang: 'pt' },
    ]);
    expect(list).toEqual([{ url: 'u', lang: 'en' }]);
  });
});
