import { describe, expect, it } from 'vitest';
import { AVATAR_IDS, avatarInner, readViewerAvatars, withViewerAvatar } from './avatars';

describe('viewer avatars', () => {
  it('uses only pictures we know', () => {
    expect(
      readViewerAvatars({ viewer_avatars: { a: 'ninja', b: '<script>', c: 3, d: 'toString' } }),
    ).toEqual({ a: 'ninja' });
    expect(readViewerAvatars(undefined)).toEqual({});
    expect(readViewerAvatars({ viewer_avatars: 'ninja' })).toEqual({});
  });
  it('changes one viewer and forgets the deleted ones', () => {
    const all = { a: 'ninja', gone: 'cat' } as const;
    expect(withViewerAvatar(all, 'b', 'chef', ['a', 'b'])).toEqual({ a: 'ninja', b: 'chef' });
    expect(withViewerAvatar(all, 'a', null, ['a', 'b'])).toEqual({});
  });
  it('draws every one, without ids that could clash on a page', () => {
    for (const id of AVATAR_IDS) expect(avatarInner(id)).not.toMatch(/\sid=|undefined|NaN/);
  });
});
