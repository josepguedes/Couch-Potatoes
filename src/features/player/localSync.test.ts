import { describe, expect, it } from 'vitest';
import { cueTime } from './subtitles';
import { addMeasured, measuredFrom, stretchOf, timingFrom, withMeasured } from './localSync';

const base = { scale: 1, offset: 6 };

describe('withMeasured (I Am Frankie: a cut makes the delay change along the episode)', () => {
  it('leaves the timing alone when the later stretches agree', () => {
    expect(withMeasured(base, measuredFrom({ offset: 6.2 }, 400))).toBe(base);
    expect(withMeasured(base, [])).toBe(base);
  });

  it('puts a new delay in from where it was measured', () => {
    const t = withMeasured(base, measuredFrom({ offset: 8.7 }, 700));
    // Before the cut the first delay holds; after it, the other.
    expect(cueTime(100, t)).toBeCloseTo(94);
    expect(cueTime(700, t)).toBeCloseTo(700 - 8.7);
  });

  it('puts the cut where the server found it inside the stretch', () => {
    // Measured at 300 s; the delay changes at 350 s (as in the episode tested in the app).
    const t = withMeasured(
      base,
      measuredFrom(
        {
          offset: 6.4,
          parts: [
            { from: 240, offset: 6.4 },
            { from: 350, offset: 8.7 },
          ],
        },
        300,
      ),
    );
    // 6.4 and the 6 already measured are the same delay (under 0.6 s apart).
    expect(Math.abs(cueTime(320, t) - (320 - 6.4))).toBeLessThan(0.5);
    expect(cueTime(360, t)).toBeCloseTo(360 - 8.7);
  });

  it('goes back to the first delay when a later stretch agrees with it again', () => {
    const t = withMeasured(base, [
      ...measuredFrom({ offset: 44.4 }, 700),
      ...measuredFrom({ offset: 6.1 }, 1200),
    ]);
    expect(cueTime(800, t)).toBeCloseTo(800 - 44.4);
    expect(cueTime(1300, t)).toBeCloseTo(1300 - 6.1);
  });

  it('keeps the delays the first measurement already followed', () => {
    const followed = {
      scale: 1,
      offset: 6,
      parts: [
        { from: 0, offset: 6 },
        { from: 500, offset: 9 },
      ],
    };
    const t = withMeasured(followed, measuredFrom({ offset: 12 }, 1200));
    expect(cueTime(100, t)).toBeCloseTo(94);
    expect(cueTime(700, t)).toBeCloseTo(691);
    expect(cueTime(1300, t)).toBeCloseTo(1288);
  });

  it('replaces what a stretch said with what it says when measured again', () => {
    const once = measuredFrom({ offset: 44 }, 300);
    const again = addMeasured(once, measuredFrom({ offset: 6.3 }, 310));
    expect(again).toHaveLength(1);
    expect(again[0]!.offset).toBe(6.3);
  });

  it('uses what was measured where the viewer has been when there is no first answer', () => {
    expect(timingFrom(null, [])).toBeNull();
    const t = timingFrom(null, measuredFrom({ offset: 8.7 }, 400))!;
    expect(cueTime(400, t)).toBeCloseTo(400 - 8.7);
  });

  it('measures by stretches of two minutes', () => {
    expect(stretchOf(0)).toBe(0);
    expect(stretchOf(119)).toBe(0);
    expect(stretchOf(120)).toBe(1);
    expect(stretchOf(738)).toBe(6);
  });
});
