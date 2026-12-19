import { describe, expect, it } from 'vitest';
import { detectOs } from './desktop';

describe('detectOs', () => {
  it.each([
    ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120', 'windows'],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605', 'mac'],
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Safari', 'other'],
    ['Mozilla/5.0 (X11; Linux x86_64) Firefox/120', 'other'],
    ['', 'other'],
  ])('%s → %s', (ua, os) => expect(detectOs(ua)).toBe(os));
});
