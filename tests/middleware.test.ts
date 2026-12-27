import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import middleware from '../middleware';

const visit = (ip: string) =>
  middleware(new Request('https://site.test/', { headers: { 'x-real-ip': ip } }));

describe('IP gate', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://db.test');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon');
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('blocks a banned address', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json(true)),
    );
    expect((await visit('203.0.113.1'))?.status).toBe(403);
  });

  it('lets others through', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json(false)),
    );
    expect(await visit('203.0.113.2')).toBeUndefined();
  });

  it('stays up when the database cannot answer', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('no', { status: 500 })),
    );
    expect(await visit('203.0.113.3')).toBeUndefined();
  });
});
