import { describe, expect, it } from 'vitest';
import { assignableRoles, canRemove, isAdminRole, isMemberRole } from './permissions';

describe('back-office permissions (mirror of SQL rules)', () => {
  it('owner manages everyone except the owner', () => {
    expect(assignableRoles('owner', 'pending')).toEqual(['admin', 'member', 'pending', 'banned']);
    expect(assignableRoles('owner', 'admin')).toEqual(['admin', 'member', 'pending', 'banned']);
    expect(assignableRoles('owner', 'owner')).toEqual([]);
    expect(canRemove('owner', 'admin')).toBe(true);
    expect(canRemove('owner', 'owner')).toBe(false);
  });

  it('admin manages only members and pending users', () => {
    expect(assignableRoles('admin', 'pending')).toEqual(['member', 'pending', 'banned']);
    expect(assignableRoles('admin', 'admin')).toEqual([]);
    expect(assignableRoles('admin', 'owner')).toEqual([]);
    expect(canRemove('admin', 'member')).toBe(true);
    expect(canRemove('admin', 'admin')).toBe(false);
    expect(canRemove('admin', 'owner')).toBe(false);
  });

  it('members and pending users manage nobody', () => {
    for (const caller of ['member', 'pending'] as const) {
      expect(assignableRoles(caller, 'pending')).toEqual([]);
      expect(canRemove(caller, 'pending')).toBe(false);
    }
  });

  it('role groups', () => {
    expect(isAdminRole('owner')).toBe(true);
    expect(isAdminRole('member')).toBe(false);
    expect(isMemberRole('pending')).toBe(false);
    expect(isMemberRole(undefined)).toBe(false);
  });
});
