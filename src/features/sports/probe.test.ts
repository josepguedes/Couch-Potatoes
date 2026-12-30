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
});
