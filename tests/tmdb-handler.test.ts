import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET } from '../api/tmdb';

describe('GET /api/tmdb', () => {
  const calls: string[] = [];

  beforeEach(() => {
    process.env.TMDB_READ_TOKEN = 'test-token';
    calls.length = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        calls.push(url);
        return new Response('{"results":[]}', { status: 200 });
      }),
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  const get = (path: string) => GET(new Request(`https://site.test${path}`));

  it('forwards a multi-level path given as a parameter', async () => {
    const res = await get('/api/tmdb?path=trending/all/week&language=en-US');
    expect(res.status).toBe(200);
    expect(calls).toEqual([
      'https://api.themoviedb.org/3/trending/all/week?include_adult=false&language=en-US',
    ]);
  });

  it('still accepts the path in the URL', async () => {
    expect((await get('/api/tmdb/movie/603?language=pt-PT')).status).toBe(200);
    expect(calls[0]).toContain('/3/movie/603?');
  });

  it('refuses anything outside the allowlist without calling TMDB', async () => {
    const res = await get('/api/tmdb?path=account/123');
    expect(res.status).toBe(404);
    expect(res.headers.get('X-Tmdb-Path')).toBe('account%2F123');
    expect(calls).toEqual([]);
  });

  it('refuses a request with no path', async () => {
    expect((await get('/api/tmdb')).status).toBe(404);
  });
});
