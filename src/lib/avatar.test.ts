import { describe, expect, it } from 'vitest';
import { avatarColor, centerSquare, initials, isTrustedAvatarUrl } from './avatar';

const SUPA = 'https://abc.supabase.co';

describe('initials', () => {
  it.each([
    ['Maria Silva', 'MS'],
    ['  joão  ', 'J'],
    ['Ana Rita Costa', 'AC'],
    ['', '?'],
    ['😀 Fun', '😀F'],
  ])('%j → %s', (name, expected) => expect(initials(name)).toBe(expected));
});

describe('avatarColor', () => {
  it('is stable per name', () => expect(avatarColor('Mum')).toBe(avatarColor('Mum')));
});

describe('isTrustedAvatarUrl', () => {
  it('accepts our bucket', () => {
    expect(
      isTrustedAvatarUrl(`${SUPA}/storage/v1/object/public/avatars/u1/avatar.jpg?v=1`, SUPA),
    ).toBe(true);
    expect(
      isTrustedAvatarUrl(`${SUPA}/storage/v1/object/public/avatars/u1/avatar.jpg`, `${SUPA}/`),
    ).toBe(true);
  });

  it.each([
    null,
    '',
    'https://evil.example/avatar.jpg',
    `${SUPA}.evil.example/storage/v1/object/public/avatars/x.jpg`,
    `${SUPA}/storage/v1/object/public/other/x.jpg`,
    `${SUPA}/storage/v1/object/public/avatars/../other/x.jpg`,
    'javascript:alert(1)',
  ])('rejects %j', (url) => expect(isTrustedAvatarUrl(url, SUPA)).toBe(false));
});

describe('centerSquare', () => {
  it('crops landscape', () =>
    expect(centerSquare(400, 200)).toEqual({ sx: 100, sy: 0, size: 200 }));
  it('crops portrait', () => expect(centerSquare(200, 500)).toEqual({ sx: 0, sy: 150, size: 200 }));
});
