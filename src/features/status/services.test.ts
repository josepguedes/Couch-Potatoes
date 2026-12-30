import { describe, expect, it } from 'vitest';
import { barsOf, DAYS, overallOf, uptimeOf, type ServiceCheck } from './services';

const check = (state: ServiceCheck['state']): ServiceCheck => ({ id: 'api', state, ms: 100 });

describe('the status of the services', () => {
  it('is all well, partly off, or mostly down', () => {
    expect(overallOf([check('operational'), check('operational')], 0, 4)).toBe('ok');
    expect(overallOf([check('operational'), check('slow')], 0, 4)).toBe('partial');
    expect(overallOf([check('operational')], 1, 4)).toBe('partial');
    expect(overallOf([check('down'), check('operational')], 0, 4)).toBe('major');
    expect(overallOf([check('operational')], 4, 4)).toBe('major');
  });

  it('draws 90 days, with a bar grey where there is no sample', () => {
    const today = new Date('2026-12-30T12:00:00Z');
    const bars = barsOf(
      [
        { service: 'api', day: '2026-12-30', checks: 10, failures: 0, avg_ms: 50 },
        { service: 'api', day: '2026-12-29', checks: 100, failures: 2, avg_ms: 50 },
        { service: 'api', day: '2026-12-28', checks: 10, failures: 5, avg_ms: 50 },
        { service: 'database', day: '2026-12-30', checks: 10, failures: 0, avg_ms: 50 },
      ],
      'api',
      today,
    );
    expect(bars).toHaveLength(DAYS);
    expect(bars.at(-1)?.level).toBe('up');
    expect(bars.at(-2)?.level).toBe('wobble');
    expect(bars.at(-3)?.level).toBe('down');
    expect(bars.at(0)?.level).toBe('none');
  });

  it('counts the uptime of the days that have samples', () => {
    const bars = barsOf(
      [{ service: 'api', day: '2026-12-30', checks: 200, failures: 1, avg_ms: 1 }],
      'api',
      new Date('2026-12-30T12:00:00Z'),
    );
    expect(uptimeOf(bars)).toBe(99.5);
    expect(uptimeOf(barsOf([], 'api'))).toBeNull();
  });
});
