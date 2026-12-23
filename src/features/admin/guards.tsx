import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { FullScreenSpinner } from '@/components/ui/Spinner';
import { accessOf } from '@/features/access/access';
import { useMyProfile } from '@/features/profiles/hooks';
import { useI18n } from '@/i18n/i18n';
import { homePath, inDesktopApp, webPlayerEnabled } from '@/lib/desktop';
import { isAdminRole, isMemberRole } from './permissions';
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
  // The website never parks anyone on a waiting screen: pending and rejected accounts see the
  // normal site (their status is on the profile). The films are for phones; on a computer only the
  // back office stays reachable here, for admins.
  if (!inDesktopApp) {
    const backOffice = pathname.startsWith('/admin');
    if (!isMemberRole(profile.role)) return <Navigate to="/" replace />;
    // A computer watches in its app: say so, and offer it.
    if (!webPlayerEnabled && !backOffice)
      return <Navigate to="/download" replace state={{ fromFilms: true }} />;
    return <Outlet />;
  }
  // The desktop app is for approved accounts only.
  if (profile.role === 'banned') return <BannedPage name={profile.display_name} />;
  if (profile.role === 'pending')
    return <PendingApprovalPage name={profile.display_name} access={accessOf(profile)} />;
  return <Outlet />;
}

/** Owner and admins only (the database enforces this too). */
export function RequireAdmin() {
  const { data: profile } = useMyProfile();
  if (!isAdminRole(profile?.role)) return <Navigate to={homePath} replace />;
  return <Outlet />;
}
