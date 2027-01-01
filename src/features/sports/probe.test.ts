import { describe, expect, it } from 'vitest';
import { asTheyAnswer } from './probe';

describe('the sources of what was picked', () => {
  const waits: Record<string, number> = { slow: 900, fast: 10 };
  const probe = (url: string) =>
    new Promise<void>((done, fail) => {
      const ms = waits[url];
      if (ms === undefined) return fail(new Error('dead'));
      setTimeout(done, ms);
    });
  const links = (...hrefs: string[]) => hrefs.map((href) => ({ href }));

  it('hands over the first that answers, then only adds behind it', async () => {
    const seen: string[][] = [];
    const out = await asTheyAnswer(
      async (add) => {
        add(links('dead', 'slow'));
        add(links('fast', 'slow'));
      },
      (good) => seen.push(good.map((s) => s.href)),
      undefined,
      probe,
    );
    expect(seen).toEqual([['fast'], ['fast', 'slow']]);
    expect(out.map((s) => s.href)).toEqual(['fast', 'slow', 'dead']);
  });

  it('fails when the list does', async () => {
    const out = asTheyAnswer(
      () => Promise.reject(new Error('No source')),
      () => {},
      undefined,
      probe,
    );
    await expect(out).rejects.toThrow('No source');
  });

  it('keeps to the channel asked for first, whatever the picture of another', async () => {
    const pics: Record<string, { height: number; fps: number }> = {
      right576: { height: 576, fps: 25 },
      right1080: { height: 1080, fps: 25 },
      other1080: { height: 1080, fps: 50 },
    };
    const look = async (url: string) => pics[url];
    const out = await asTheyAnswer(
      async (add) => add(links('other1080', 'right576', 'right1080')),
      () => {},
      undefined,
      look,
      (s) => (s.href.startsWith('right') ? 1 : 0),
    );
    expect(out.map((s) => s.href)).toEqual(['right1080', 'right576', 'other1080']);
  });
});

describe('a better picture while playing', () => {
  const s = (href: string, title = 'CH') => ({ href, title, name: null });
  it('takes a clearly better source of the same channel, and nothing less', async () => {
    const { betterThan, pictures } = await import('./probe');
    pictures.set('a', { height: 576, fps: 25 });
    pictures.set('b', { height: 1080, fps: 25 });
    pictures.set('c', { height: 600, fps: 25 });
    pictures.set('d', { height: 1080, fps: 50 });
    const list = [s('a'), s('c'), s('b'), s('d', 'OTHER')];
    expect(betterThan(list, 0, (x) => x.title ?? '')).toBe(2);
    expect(betterThan([s('a'), s('c')], 0, (x) => x.title ?? '')).toBe(-1);
  });
});
