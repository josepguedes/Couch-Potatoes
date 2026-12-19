import type { AppRole } from '@/lib/database.types';

/**
 * Mirrors the rules enforced in SQL (admin_set_role / admin_remove_user) so the
 * UI only offers actions that will succeed. The database remains the authority.
 */
export function assignableRoles(caller: AppRole, target: AppRole): AppRole[] {
  if (caller !== 'owner' && caller !== 'admin') return [];
  if (target === 'owner') return [];
  if (caller === 'admin' && target === 'admin') return [];
  return caller === 'owner'
    ? ['admin', 'member', 'pending', 'banned']
    : ['member', 'pending', 'banned'];
}

export function canRemove(caller: AppRole, target: AppRole): boolean {
  if (caller === 'owner') return target !== 'owner';
  if (caller === 'admin') return target === 'member' || target === 'pending';
  return false;
}

export const isAdminRole = (role: AppRole | undefined) => role === 'owner' || role === 'admin';
export const isMemberRole = (role: AppRole | undefined) =>
  role === 'owner' || role === 'admin' || role === 'member';
