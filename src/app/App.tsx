import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { lazy, Suspense } from 'react';
import { RouterProvider } from 'react-router-dom';
import { AuthProvider } from '@/features/auth/AuthProvider';
import { EmailVerifiedModal } from '@/features/auth/EmailVerifiedModal';
import { I18nProvider } from '@/i18n/I18nProvider';
import { TmdbError } from '@/lib/tmdb/client';
import { ConfirmHost } from '@/components/confirm/ConfirmHost';
import { ToastViewport } from '@/components/toast/ToastViewport';
import { ChristmasFavicon } from '@/features/christmas/ChristmasFavicon';
import { DesktopIconSync } from '@/features/themes/DesktopIconSync';
import { ThemeSync } from '@/features/themes/ThemeSync';
import { StatusGate } from '@/features/status/StatusGate';
import { BanGate } from '@/features/security/BanGate';
import { OnlineShare } from '@/features/online/live';
import { piece } from '@/lib/chunks';
import { inTvApp } from '@/lib/desktop';
import { router } from './router';

/** The app installed on a television has its own pages, made for a remote. */
const TvApp = lazy(piece(() => import('@/features/cast/TvApp')));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000,
      gcTime: 30 * 60 * 1000,
      refetchOnWindowFocus: false,
      // Retry once on transient failures, never on "not found".
      retry: (count, error) => !(error instanceof TmdbError && error.status === 404) && count < 1,
    },
  },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <I18nProvider>
        <AuthProvider>
          {inTvApp ? (
            <>
              <OnlineShare />
              <BanGate>
                <StatusGate>
                  <Suspense fallback={null}>
                    <TvApp />
                  </Suspense>
                </StatusGate>
              </BanGate>
            </>
          ) : (
            <>
              <ThemeSync />
              <OnlineShare />
              <EmailVerifiedModal />
              <DesktopIconSync />
              <ChristmasFavicon />
              <BanGate>
                <StatusGate>
                  <RouterProvider router={router} />
                </StatusGate>
              </BanGate>
              <ConfirmHost />
              <ToastViewport go={(href) => void router.navigate(href)} />
            </>
          )}
        </AuthProvider>
      </I18nProvider>
    </QueryClientProvider>
  );
}
