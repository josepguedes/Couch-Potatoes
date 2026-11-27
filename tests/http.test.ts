import { describe, expect, it } from 'vitest';
import { cdnCache, errorResponse, json } from '../api/_lib/http';
import { GET as health } from '../api/health';

describe('api/_lib/http', () => {
  it('builds CDN cache headers with stale-while-revalidate', () => {
    expect(cdnCache(3600)).toBe('public, max-age=0, s-maxage=3600, stale-while-revalidate=14400');
    expect(cdnCache(60, 30)).toBe('public, max-age=0, s-maxage=60, stale-while-revalidate=30');
  });

  it('returns JSON responses', async () => {
    const res = json({ a: 1 }, { status: 201 });
    expect(res.status).toBe(201);
    expect(res.headers.get('Content-Type')).toContain('application/json');
    expect(await res.json()).toEqual({ a: 1 });
  });

  it('never caches errors', () => {
    const res = errorResponse(404, 'nope');
    expect(res.status).toBe(404);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
  });

  it('health reports whether TMDB is configured without leaking the token', async () => {
    const body = await health().json();
    expect(body).toEqual({ ok: true, tmdbConfigured: expect.any(Boolean) });
    expect(JSON.stringify(body)).not.toContain(process.env.TMDB_READ_TOKEN ?? '__none__');
  });
});
