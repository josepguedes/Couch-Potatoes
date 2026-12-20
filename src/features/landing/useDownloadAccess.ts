import { useAuth } from '@/features/auth/auth-context';
import { useMyProfile } from '@/features/profiles/hooks';

/**
 * Who may download. The buttons are shown to everybody, but only an approved account gets the
 * file: the rest are sent to sign in (or told their account is still waiting).
 */
export type DownloadAccess = 'loading' | 'guest' | 'pending' | 'rejected' | 'member';

export function useDownloadAccess(): DownloadAccess {
  const { user, loading } = useAuth();
  const { data: profile, isPending } = useMyProfile();
  if (loading) return 'loading';
  if (!user) return 'guest';
  if (isPending) return 'loading';
  const role = profile?.role;
  if (role === 'owner' || role === 'admin' || role === 'member') return 'member';
  return role === 'banned' ? 'rejected' : 'pending';
}
