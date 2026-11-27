import { Suspense, useEffect, useState } from 'react';
import { NavLink, Outlet, ScrollRestoration, useLocation } from 'react-router-dom';
import { PageLoader } from '@/components/ui/LogoLoader';
import { Avatar } from '@/components/Avatar';
import { Footer } from '@/components/Footer';
import { isAdminRole } from '@/features/admin/permissions';
import { SearchBox } from '@/components/SearchBox';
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
  { to: '/coming-soon', key: 'nav.comingSoon', icon: '⏳' },
  { to: '/library', key: 'nav.library', icon: '▶' },
];

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `relative rounded-lg px-3 py-2 text-sm font-medium transition-colors after:absolute after:inset-x-3 after:bottom-0.5 after:h-0.5 after:origin-left after:rounded-full after:bg-accent after:transition-transform after:duration-300 ${
    isActive
      ? 'bg-surface-2 text-accent after:scale-x-100'
      : 'text-muted hover:bg-surface hover:text-text after:scale-x-0 hover:after:scale-x-50'
  }`;

export function Layout() {
  const { t } = useI18n();
  const { data: profile } = useMyProfile();
  const changeLanguage = useChangeLanguage();
  useProfileLanguageSync();
  const { pathname } = useLocation();
  // The bar gets a shadow once the page has moved, so it reads as floating over the content.
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <PlayerProvider>
      <div className="flex min-h-dvh flex-col">
        <ScrollRestoration />
        <header
          className={`border-border/60 sticky top-0 z-40 border-b backdrop-blur transition-[background-color,box-shadow] duration-300 ${
            scrolled ? 'bg-bg/95 shadow-lg shadow-black/40' : 'bg-bg/70'
          }`}
        >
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
              <SearchBox />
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
          <Suspense fallback={<PageLoader />}>
            {/* Each page eases in when you move between them. */}
            <div key={pathname} className="animate-[cp-appear_.35s_ease-out]">
              <Outlet />
            </div>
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
