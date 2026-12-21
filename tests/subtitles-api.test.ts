import { afterEach, describe, expect, it, vi } from 'vitest';
import { GET } from '../api/subtitles';

const ask = (url: string) =>
  GET(new Request(`https://site.test/api/subtitles?url=${encodeURIComponent(url)}`));

afterEach(() => vi.unstubAllGlobals());

describe('subtitle proxy', () => {
  it('returns the file of a known host', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('WEBVTT')),
    );
    const res = await ask('https://subs5.strem.io/en/download/1');
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('WEBVTT');
  });

  it('refuses anything else, including look-alike names and plain http', async () => {
    const fetched = vi.fn();
    vi.stubGlobal('fetch', fetched);
    for (const url of [
      'https://example.com/a.srt',
      'https://evilstrem.io/a.srt',
      'http://subs5.strem.io/a.srt',
      'https://127.0.0.1/a.srt',
    ])
      expect((await ask(url)).status).toBe(403);
    expect((await ask('nonsense')).status).toBe(400);
    expect(fetched).not.toHaveBeenCalled();
  });

  it('does not follow a redirect to another host', async () => {
    const fetched = vi.fn(
      async () =>
        new Response(null, { status: 302, headers: { location: 'https://example.com/x' } }),
    );
    vi.stubGlobal('fetch', fetched);
    expect((await ask('https://opensubtitles-v3.strem.io/x')).status).toBe(403);
    expect(fetched).toHaveBeenCalledTimes(1);
  });
});
