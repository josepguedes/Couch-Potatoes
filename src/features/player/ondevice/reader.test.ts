import { afterEach, describe, expect, it, vi } from 'vitest';

const openLink = vi.hoisted(() => vi.fn());
vi.mock('./link', () => ({ openLink }));
import { readRange } from './reader';

const file = Uint8Array.from({ length: 100 }, (_, i) => i);
const src = () => ({ link: 'https://a/link', url: 'https://a/old', total: 100 });
const answer = (from: number, to: number) => new Response(file.slice(from, to), { status: 206 });
const rangeOf = (init: RequestInit) =>
  /bytes=(\d+)-(\d+)/
    .exec((init.headers as Record<string, string>).Range!)!
    .slice(1)
    .map(Number);

afterEach(() => {
  vi.unstubAllGlobals();
  openLink.mockReset();
});

describe('reading a stretch of the file', () => {
  it('goes on from the last byte when the answer is cut short or the network fails', async () => {
    const asked: number[] = [];
    vi.stubGlobal('fetch', async (_: string, init: RequestInit) => {
      const [from, to] = rangeOf(init) as [number, number];
      asked.push(from);
      if (asked.length === 1) return answer(from, from + 7);
      if (asked.length === 2) throw new TypeError('Load failed');
      return answer(from, to + 1);
    });
    expect(await readRange(src(), 10, 29)).toEqual(file.slice(10, 30));
    expect(asked).toEqual([10, 17, 17]);
  });

  it('asks for a new address when the link expired', async () => {
    openLink.mockResolvedValue({ target: 'https://a/new', total: 100 });
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      const [from, to] = rangeOf(init) as [number, number];
      return url.endsWith('new') ? answer(from, to + 1) : new Response('', { status: 403 });
    });
    const s = src();
    expect(await readRange(s, 0, 9)).toEqual(file.slice(0, 10));
    expect(s.url).toBe('https://a/new');
  });

  it('gives up when new addresses are refused too', async () => {
    openLink.mockResolvedValue({ target: 'https://a/new', total: 100 });
    vi.stubGlobal('fetch', async () => new Response('', { status: 404 }));
    await expect(readRange(src(), 0, 9)).rejects.toThrow('HTTP 404');
    expect(openLink).toHaveBeenCalledTimes(2);
  });

  it('stops trying once nobody wants it', async () => {
    const get = vi.fn(async () => {
      throw new TypeError('Load failed');
    });
    vi.stubGlobal('fetch', get);
    await expect(readRange(src(), 0, 9, { alive: () => false })).rejects.toThrow('Load failed');
    expect(get).toHaveBeenCalledTimes(1);
  });
});
