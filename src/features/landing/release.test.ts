import { expect, it } from 'vitest';
import { parseRelease } from './release';

it('reads the version and day of a release, and nothing from anything else', () => {
  const r = parseRelease({ tag_name: 'desktop-v0.1.27', published_at: '2026-12-23T11:02:21Z' });
  expect(r?.version).toBe('0.1.27');
  expect(r?.date.toISOString()).toBe('2026-12-23T11:02:21.000Z');
  expect(parseRelease({ message: 'API rate limit exceeded' })).toBeNull();
  expect(parseRelease(null)).toBeNull();
});
