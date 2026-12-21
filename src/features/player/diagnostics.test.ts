import { describe, expect, it } from 'vitest';
import { redact } from './diagnostics';

describe('redact', () => {
  it('keeps only the host of a link', () => {
    expect(redact('-i https://torrentio.strem.fun/resolve/realdebrid/SECRET/x.mkv -map')).toBe(
      '-i https://torrentio.strem.fun/… -map',
    );
    expect(redact('GET /probe?src=https%3A%2F%2Fhost.com%2FSECRET → 200')).not.toContain('SECRET');
    expect(redact('magnet:?xt=urn:btih:abc')).toBe('magnet:…');
  });

  it('hides the user name in paths', () => {
    expect(redact('C:\\Users\\Ana Maria\\AppData')).toBe('C:\\Users\\…\\AppData');
    expect(redact('/Users/ana/Library')).toBe('/Users/…/Library');
  });
});
