import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchSubtitles } from './subtitles';

const SRT = '1\n00:00:01,000 --> 00:00:02,000\nHello\n';
const HOST = 'https://subs5.strem.io/en/download/1';

/** The subtitle host is blocked (CORS), and so is the local server when `local` is false. */
function network(local: boolean) {
  const asked: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      asked.push(url);
      if (url.startsWith('/api/subtitles') || (local && url.startsWith('http://127.0.0.1')))
        return new Response(SRT);
      throw new TypeError('Failed to fetch');
    }),
  );
  return asked;
}

afterEach(() => vi.unstubAllGlobals());

describe('subtitles without a working streaming server', () => {
  it('uses the site when there is no server', async () => {
    const asked = network(false);
    expect((await fetchSubtitles(HOST, null)).cues).toHaveLength(1);
    expect(asked.at(-1)).toMatch(/^\/api\/subtitles\?url=/);
  });

  it('uses the site when the server cannot reach the host', async () => {
    const asked = network(false);
    expect((await fetchSubtitles(HOST, 'http://127.0.0.1:8790')).cues).toHaveLength(1);
    expect(asked).toHaveLength(3);
  });

  it('leaves the site alone when the server works', async () => {
    const asked = network(true);
    await fetchSubtitles(HOST, 'http://127.0.0.1:8790');
    expect(asked.some((u) => u.startsWith('/api/'))).toBe(false);
  });
});
