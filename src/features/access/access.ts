import type { Profile } from '@/lib/database.types';

/** Where an account stands. `none`: signed up but never asked to be let in. */
export type Access = 'member' | 'none' | 'requested' | 'rejected' | 'banned';

export function accessOf(
  p: Pick<Profile, 'role' | 'access_requested_at' | 'access_rejected_at'>,
): Access {
  if (p.role === 'banned') return 'banned';
  if (p.role !== 'pending') return 'member';
  if (p.access_rejected_at) return 'rejected';
  return p.access_requested_at ? 'requested' : 'none';
}
