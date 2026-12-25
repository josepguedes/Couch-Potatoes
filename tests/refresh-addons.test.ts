import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET } from '../api/refresh-addons';
import { refreshAddons, type AddonsDb } from '../src/features/addons/refresh';

const manifest = (version: string) => ({
  id: 'org.test',
  name: 'Test',
  version,
  resources: ['stream'],
  types: ['movie'],
});

function fakeDb(rows: { id: string; manifest_url: string; manifest: unknown }[]) {
  const saved: string[] = [];
  const db: AddonsDb = {
    list: async () => rows,
    update: async (id) => {
      saved.push(id);
    },
  };
  return { db, saved };
}

describe('refreshAddons', () => {
  it('saves them all, and says which ones changed', async () => {
    const { db, saved } = fakeDb([
      { id: 'a', manifest_url: 'https://a.test/manifest.json', manifest: manifest('1.0.0') },
      { id: 'b', manifest_url: 'https://b.test/manifest.json', manifest: manifest('1.0.0') },
    ]);
    const get = vi.fn(async (url: string | URL | Request) =>
      Response.json(manifest(String(url).includes('a.test') ? '1.1.0' : '1.0.0')),
    ) as unknown as typeof fetch;
    const result = await refreshAddons(db, get);
    expect(result).toEqual({ checked: 2, updated: ['Test'], failed: [] });
    expect(saved).toEqual(['a', 'b']);
  });

  it('leaves an addon that is down or answers badly as it is, and carries on', async () => {
    const { db, saved } = fakeDb([
      { id: 'a', manifest_url: 'https://a.test/manifest.json', manifest: manifest('1.0.0') },
      { id: 'b', manifest_url: 'https://b.test/manifest.json', manifest: manifest('1.0.0') },
      { id: 'c', manifest_url: 'https://c.test/manifest.json', manifest: manifest('1.0.0') },
    ]);
    const get = vi.fn(async (url: string | URL | Request) => {
      if (String(url).includes('a.test')) throw new Error('offline');
      if (String(url).includes('b.test')) return Response.json({ nonsense: true });
      return Response.json(manifest('2.0.0'));
    }) as unknown as typeof fetch;
    const result = await refreshAddons(db, get);
    expect(result.failed).toEqual(['https://a.test', 'https://b.test']);
    expect(saved).toEqual(['c']);
  });
});

describe('GET /api/refresh-addons', () => {
  beforeEach(() => {
    process.env.CRON_SECRET = 'secret';
    process.env.VITE_SUPABASE_URL = 'https://db.test';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'key';
  });
  afterEach(() => {
    delete process.env.CRON_SECRET;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  });

  it('refuses anyone without the secret', async () => {
    const none = await GET(new Request('https://site.test/api/refresh-addons'));
    const wrong = await GET(
      new Request('https://site.test/api/refresh-addons', {
        headers: { authorization: 'Bearer nope' },
      }),
    );
    expect(none.status).toBe(401);
    expect(wrong.status).toBe(401);
  });

  it('does nothing when it is not configured', async () => {
    delete process.env.CRON_SECRET;
    const res = await GET(new Request('https://site.test/api/refresh-addons'));
    expect(res.status).toBe(500);
  });
});
