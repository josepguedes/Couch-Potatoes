import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { FullScreenSpinner } from '@/components/ui/Spinner';
import { useMyProfile } from '@/features/profiles/hooks';
import { useI18n } from '@/i18n/i18n';
import { homePath, webPlayerEnabled } from '@/lib/desktop';
import { isAdminRole } from './permissions';
import { WebPausedPage } from './WebPausedPage';
import { BannedPage } from './BannedPage';
import { PendingApprovalPage } from './PendingApprovalPage';

/** Approved family members only; pending users see the waiting screen. */
export function RequireMember() {
  const { t } = useI18n();
  const { pathname } = useLocation();
  const { data: profile, isPending, isError, refetch } = useMyProfile();

  if (isPending) return <FullScreenSpinner label={t('common.loading')} />;
  if (isError) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-3 p-4">
        <Alert tone="error">{t('error.generic')}</Alert>
        <Button variant="secondary" onClick={() => refetch()}>
          {t('common.retry')}
        </Button>
      </div>
    );
  }
  if (profile.role === 'banned') return <BannedPage name={profile.display_name} />;
  if (profile.role === 'pending') return <PendingApprovalPage name={profile.display_name} />;
  // Beta: watching is in the desktop app only. The back office stays reachable on the web.
  if (!webPlayerEnabled && !pathname.startsWith('/admin')) {
    return <WebPausedPage admin={isAdminRole(profile.role)} />;
  }
  return <Outlet />;
}

/** Owner and admins only (the database enforces this too). */
export function RequireAdmin() {
  const { data: profile } = useMyProfile();
  if (!isAdminRole(profile?.role)) return <Navigate to={homePath} replace />;
  return <Outlet />;
}
