import { ViewerProvider } from '@/features/viewers/ViewerProvider';
import { Navigate, Outlet, useLocation, useSearchParams } from 'react-router-dom';
import { FullScreenSpinner } from '@/components/ui/Spinner';
import { useI18n } from '@/i18n/i18n';
import { useAuth } from './auth-context';
import { inDesktopApp } from '@/lib/desktop';
import { onPhone } from '@/lib/phone';
import { afterLoginPath, loginPath } from './redirect';

/** Renders child routes only for signed-in users; otherwise sends them to /login?next=… */
export function RequireAuth() {
  const { session, loading } = useAuth();
  const location = useLocation();
  const { t } = useI18n();

  if (loading) return <FullScreenSpinner label={t('common.loading')} />;
  if (!session) {
    return <Navigate to={loginPath(location.pathname + location.search)} replace />;
  }
  return (
    <ViewerProvider>
      <Outlet />
    </ViewerProvider>
  );
}

/** For /login and /signup: signed-in users go straight to where they were heading. */
export function GuestOnly() {
  const { session, loading } = useAuth();
  const [params] = useSearchParams();
  const { t } = useI18n();

  if (loading) return <FullScreenSpinner label={t('common.loading')} />;
  if (session)
    return <Navigate to={afterLoginPath(params.get('next'), inDesktopApp || onPhone)} replace />;
  return <Outlet />;
}
