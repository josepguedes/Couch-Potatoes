import { describe, expect, it } from 'vitest';
import { accessOf } from './access';

const at = '2026-12-21T10:00:00Z';
const profile = (role: 'pending' | 'member' | 'banned', asked = false, refused = false) => ({
  role,
  access_requested_at: asked ? at : null,
  access_rejected_at: refused ? at : null,
});

describe('accessOf', () => {
  it('has not asked until the button is pressed', () => {
    expect(accessOf(profile('pending'))).toBe('none');
    expect(accessOf(profile('pending', true))).toBe('requested');
  });
  it('keeps a rejected account apart from a waiting one', () => {
    expect(accessOf(profile('pending', true, true))).toBe('rejected');
  });
  it('lets the role win', () => {
    expect(accessOf(profile('member', true))).toBe('member');
    expect(accessOf(profile('banned'))).toBe('banned');
  });
});
