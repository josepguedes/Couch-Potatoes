import { describe, expect, it } from 'vitest';
import { fasterAlternative, type RankedStream } from './ranking';

const source = (href: string, res: number, seeders: number, kind = 'torrent') =>
  ({ href, kind, score: 100, info: { res, seeders, cached: false } }) as unknown as RankedStream;

describe('fasterAlternative', () => {
  const current = source('a', 1080, 4);

  it('picks a much better shared torrent of the same quality, never a lower one', () => {
    const list = [current, source('low', 720, 900), source('few', 1080, 6), source('b', 1080, 40)];
    expect(fasterAlternative(list, current, new Set())?.href).toBe('b');
  });

  it('has nothing to offer when the others are no quicker or already tried', () => {
    const list = [current, source('few', 1080, 6), source('b', 1080, 40)];
    expect(fasterAlternative(list, current, new Set(['b']))).toBeNull();
  });
});
