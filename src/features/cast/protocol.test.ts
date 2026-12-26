import { describe, expect, it } from 'vitest';
import { cueTime } from '@/features/player/subtitles';
import { atVideoTimes, joiner, readCode, seal, secretOf, split, unseal } from './protocol';

describe('the code of the television', () => {
  it('is read however it was typed', () => {
    expect(readCode('abcd-2345')).toBe('ABCD2345');
    expect(readCode(' ABCD 2345 ')).toBe('ABCD2345');
  });
  it('is refused when it can not be one', () => {
    expect(readCode('ABCD234')).toBeNull();
    expect(readCode('ABCD-234O')).toBeNull(); // no letter O: it looks like a zero
  });
});

describe('what is said to the television', () => {
  it('arrives whole, in parts and out of order', async () => {
    const { key } = await secretOf('ABCD2345');
    const cues = Array.from({ length: 4000 }, (_, i) => [i, i + 1, `Olá, não é? ${i}`]);
    const parts = split(await seal(key, { t: 'cues', cues }), 'a');
    expect(parts.length).toBeGreaterThan(1);
    const join = joiner();
    const texts = parts.reverse().map(join);
    expect(texts.slice(0, -1).every((x) => x === null)).toBe(true);
    expect(await unseal(key, texts.at(-1)!)).toEqual({ t: 'cues', cues });
  });
  it('is only read with the same code', async () => {
    const [a, b] = await Promise.all([secretOf('ABCD2345'), secretOf('ABCD2346')]);
    expect(a.topic).not.toBe(b.topic);
    await expect(unseal(b.key, await seal(a.key, { t: 'hello' }))).rejects.toThrow();
  });
});

describe('the subtitles at the times of the video', () => {
  it('match what the player here would show, with speed, delay and cuts', () => {
    const cues = [10, 100, 1000, 3000].map((start) => ({
      start,
      end: start + 2,
      text: `${start}`,
    }));
    const timings = [
      { scale: 1, offset: 0 },
      { scale: 25 / 24, offset: -3.5 },
      {
        scale: 1,
        offset: 2,
        parts: [
          { from: 0, offset: 2 },
          { from: 500, offset: 12 },
        ],
      },
    ];
    for (const timing of timings)
      atVideoTimes(cues, timing, 0.5).forEach(([start, end], i) => {
        expect(cueTime(start, timing, 0.5)).toBeCloseTo(cues[i]!.start, 1);
        expect(cueTime(end, timing, 0.5)).toBeCloseTo(cues[i]!.end, 1);
      });
  });
});
