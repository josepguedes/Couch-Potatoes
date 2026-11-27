import { Suspense } from 'react';
import { NavLink, Outlet, ScrollRestoration } from 'react-router-dom';
import { Spinner } from '@/components/ui/Spinner';
import { Avatar } from '@/components/Avatar';
import { Footer } from '@/components/Footer';
import { isAdminRole } from '@/features/admin/permissions';
import { LanguageToggle } from '@/components/LanguageToggle';
import { PlayerProvider } from '@/features/player/PlayerProvider';
import { useChangeLanguage, useMyProfile, useProfileLanguageSync } from '@/features/profiles/hooks';
import type { MessageKey } from '@/i18n/en';
import { useI18n } from '@/i18n/i18n';

const NAV: { to: string; key: MessageKey; icon: string }[] = [
  { to: '/', key: 'nav.home', icon: '⌂' },
  { to: '/movies', key: 'nav.movies', icon: '🎬' },
  { to: '/series', key: 'nav.series', icon: '📺' },
  { to: '/anime', key: 'nav.anime', icon: '✦' },
  { to: '/search', key: 'nav.search', icon: '⌕' },
  { to: '/library', key: 'nav.library', icon: '▶' },
];

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
    isActive ? 'bg-surface-2 text-accent' : 'text-muted hover:bg-surface hover:text-text'
  }`;

export function Layout() {
  const { t } = useI18n();
  const { data: profile } = useMyProfile();
  const changeLanguage = useChangeLanguage();
  useProfileLanguageSync();

  return (
    <PlayerProvider>
      <div className="flex min-h-dvh flex-col">
        <ScrollRestoration />
        <header className="border-border/60 bg-bg/85 sticky top-0 z-40 border-b backdrop-blur">
          <div className="mx-auto flex h-16 max-w-screen-2xl items-center gap-4 px-4 lg:px-8">
            <NavLink to="/" className="text-text flex items-center gap-2 font-semibold">
              <img src="/favicon.svg" alt="" className="size-8" />
              <span className="hidden sm:inline">{t('app.name')}</span>
            </NavLink>

            <nav aria-label={t('nav.main')} className="hidden flex-1 items-center gap-1 md:flex">
              {NAV.map((item) => (
                <NavLink key={item.to} to={item.to} end={item.to === '/'} className={linkClass}>
                  {t(item.key)}
                </NavLink>
              ))}
            </nav>

            <div className="ml-auto flex items-center gap-2">
              {isAdminRole(profile?.role) && (
                <NavLink to="/admin" className={linkClass}>
                  {t('nav.admin')}
                </NavLink>
              )}
              <LanguageToggle onChange={changeLanguage} />
              <NavLink
                to="/profile"
                aria-label={t('nav.profile')}
                title={profile?.display_name ?? t('nav.profile')}
                className={({ isActive }) =>
                  `ring-offset-bg rounded-full ring-offset-2 ${isActive ? 'ring-accent ring-2' : ''}`
                }
              >
                <Avatar name={profile?.display_name ?? ''} url={profile?.avatar_url} size="sm" />
              </NavLink>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-screen-2xl flex-1 px-4 py-6 pb-24 md:pb-6 lg:px-8">
          <Suspense
            fallback={
              <div className="text-accent grid place-items-center py-32">
                <Spinner className="size-10" />
              </div>
            }
          >
            <Outlet />
          </Suspense>
        </main>

        <Footer />

        {/* Mobile bottom tab bar */}
        <nav
          aria-label={t('nav.main')}
          className="border-border/60 bg-bg/95 fixed inset-x-0 bottom-0 z-40 grid grid-cols-6 border-t pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
        >
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `flex flex-col items-center gap-0.5 py-2 text-[11px] ${
                  isActive ? 'text-accent' : 'text-muted'
                }`
              }
            >
              <span aria-hidden className="text-lg leading-none">
                {item.icon}
              </span>
              <span className="max-w-full truncate px-1">{t(item.key)}</span>
            </NavLink>
          ))}
        </nav>
      </div>
    </PlayerProvider>
  );
}
