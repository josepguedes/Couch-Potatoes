import { useQueryClient } from '@tanstack/react-query';
import { useEffect, type ReactNode } from 'react';
import { BannedPage } from '@/features/admin/BannedPage';
import { useAuth } from '@/features/auth/auth-context';
import { profileKeys, useMyProfile } from '@/features/profiles/hooks';

/** A banned account sees this and nothing else: website, apps and television. */
export function BanGate({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { data: profile } = useMyProfile();
  const queryClient = useQueryClient();
  const id = user?.id;

  // Also for someone who is already inside when the ban falls.
  useEffect(() => {
    if (!id) return;
    const timer = setInterval(
      () => void queryClient.invalidateQueries({ queryKey: profileKeys.one(id) }),
      60_000,
    );
    return () => clearInterval(timer);
  }, [id, queryClient]);

  if (profile?.role === 'banned') return <BannedPage name={profile.display_name} />;
  return children;
}
