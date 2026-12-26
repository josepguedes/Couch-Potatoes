import { isMemberRole } from '@/features/admin/permissions';
import { useMyProfile } from '@/features/profiles/hooks';
import { webPlayerEnabled } from '@/lib/desktop';

/** Watching on the website: where the web player is on, and for every approved account. */
export function useWebPlayer(): boolean {
  const { data: profile } = useMyProfile();
  return webPlayerEnabled || isMemberRole(profile?.role);
}
