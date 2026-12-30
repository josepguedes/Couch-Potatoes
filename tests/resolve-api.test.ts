import { afterEach, describe, expect, it, vi } from 'vitest';
import { isPrivateAddress, isPublicUrl } from '../api/_lib/netguard';
import { follow, LinkRefused, POST } from '../api/resolve';

const redirect = (to: string) => new Response(null, { status: 302, headers: { location: to } });
const anyone = () => Promise.resolve(true);

afterEach(() => vi.unstubAllGlobals());

describe('resolving a source link', () => {
  it('follows the redirects to the file and tells TorBox where the viewer is', async () => {
    const asked: string[] = [];
    vi.stubGlobal('fetch', (u: URL) => {
      asked.push(u.toString());
      if (u.hostname === 'addon.test') return redirect('https://api.torbox.app/dl?token=k');
      if (u.hostname === 'api.torbox.app') return redirect('https://cdn.test/file.mkv');
      return new Response('x', {
        status: 206,
        headers: { 'content-range': 'bytes 0-0/1234' },
      });
    });
    expect(await follow(new URL('https://addon.test/r'), '1.2.3.4', anyone)).toEqual({
      url: 'https://cdn.test/file.mkv',
      total: 1234,
    });
    expect(asked[1]).toContain('user_ip=1.2.3.4');
    expect(asked[2]).not.toContain('user_ip');
  });

  it('checks every hop, and gives up on errors and endless redirects', async () => {
    vi.stubGlobal('fetch', () => redirect('https://inside.test/'));
    const outside = (u: URL) => Promise.resolve(u.hostname !== 'inside.test');
    expect(await follow(new URL('https://addon.test/'), null, outside)).toBeNull();
    expect(await follow(new URL('https://addon.test/'), null, anyone)).toBeNull();
    vi.stubGlobal('fetch', () => new Response('no', { status: 404 }));
    expect(await follow(new URL('https://addon.test/'), null, anyone)).toBeNull();
  });

  it('refuses private addresses', async () => {
    for (const a of ['127.0.0.1', '10.1.1.1', '192.168.1.5', '169.254.169.254', '::1', 'fd00::1'])
      expect(isPrivateAddress(a)).toBe(true);
    expect(isPrivateAddress('8.8.8.8')).toBe(false);
    for (const u of ['http://example.com', 'https://127.0.0.1', 'https://example.com:8443'])
      expect(await isPublicUrl(new URL(u))).toBe(false);
  });

  it('needs a signed-in caller', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://db.test');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'k');
    const res = await POST(new Request('https://x.test/api/resolve', { method: 'POST' }));
    expect(res.status).toBe(401);
    vi.unstubAllEnvs();
  });
});

describe("Torrentio's refusal video", () => {
  it("isn't taken for the film: the debrid service's refusal is told apart", async () => {
    vi.stubGlobal('fetch', () =>
      redirect('https://torrentio.strem.fun/videos/failed_access_v3.mp4'),
    );
    await expect(
      follow(new URL('https://torrentio.strem.fun/resolve/x'), null, anyone),
    ).rejects.toThrow(LinkRefused);
  });
});
