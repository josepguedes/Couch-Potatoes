import { describe, expect, it } from 'vitest';
import { detectOs, detectPhone } from './desktop';

describe('detectOs', () => {
  it.each([
    ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120', 'windows'],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605', 'mac'],
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Safari', 'other'],
    ['Mozilla/5.0 (X11; Linux x86_64) Firefox/120', 'other'],
    ['', 'other'],
  ])('%s → %s', (ua, os) => expect(detectOs(ua)).toBe(os));
});

describe('detectPhone', () => {
  const iphone =
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
  const android =
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36';
  const mac =
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15';

  it('knows an iPhone and an Android phone', () => {
    expect(detectPhone(iphone)).toBe('ios');
    expect(detectPhone(android)).toBe('android');
  });
  it('takes an iPad that says it is a Mac for what it is: it has a touch screen', () => {
    expect(detectPhone(mac, 5)).toBe('ios');
  });
  it('leaves computers alone', () => {
    expect(detectPhone(mac, 0)).toBeNull();
    expect(detectPhone('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/124.0')).toBeNull();
  });
});
