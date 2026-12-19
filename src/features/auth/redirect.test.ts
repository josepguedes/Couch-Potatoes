import { describe, expect, it } from 'vitest';
import { loginPath, safeNext } from './redirect';

describe('safeNext', () => {
  it.each(['/home', '/movies', '/title/movie/603?tab=cast', '/search?q=a%2Fb'])(
    'keeps %s',
    (path) => {
      expect(safeNext(path)).toBe(path);
    },
  );

  it.each([
    null,
    undefined,
    '',
    'movies',
    'https://evil.example',
    '//evil.example',
    '/\\evil.example',
    '/\t/evil.example',
    '/\n/evil.example',
    'javascript:alert(1)',
  ])('rejects %j', (value) => {
    expect(safeNext(value)).toBe('/home');
  });
});

describe('loginPath', () => {
  it('omits next for home', () => expect(loginPath('/home')).toBe('/login'));
  it('encodes next', () => expect(loginPath('/search?q=x')).toBe('/login?next=%2Fsearch%3Fq%3Dx'));
  it('drops unsafe next', () => expect(loginPath('//evil')).toBe('/login'));
});
