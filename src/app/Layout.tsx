import { Suspense, useEffect, useState } from 'react';
import { NavLink, Outlet, ScrollRestoration, useLocation } from 'react-router-dom';
import { PageLoader } from '@/components/ui/LogoLoader';
import { NavIcon, type NavIconName } from '@/components/NavIcons';
import { ProfileMenu } from '@/components/ProfileMenu';
import { Footer } from '@/components/Footer';
import { SearchBox } from '@/components/SearchBox';
import { BetaBadge } from '@/components/BetaBadge';
import { PotatoLogo } from '@/components/PotatoLogo';
import { christmasFaviconHref } from '@/components/potato';
import { ChristmasLights } from '@/features/christmas/ChristmasLights';
import { Snowfall } from '@/features/christmas/Snowfall';
import { useChristmas } from '@/features/christmas/christmas';
import { DesktopUpdateBanner } from '@/features/themes/DesktopUpdateBanner';
import { newsEnabled } from '@/lib/desktop';
import { PlayerProvider } from '@/features/player/PlayerProvider';
import { useProfileLanguageSync } from '@/features/profiles/hooks';
import type { MessageKey } from '@/i18n/en';
import { useI18n } from '@/i18n/i18n';

const ALL_NAV: { to: string; key: MessageKey; icon: NavIconName }[] = [
  { to: '/home', key: 'nav.home', icon: 'home' },
  { to: '/movies', key: 'nav.movies', icon: 'movies' },
  { to: '/series', key: 'nav.series', icon: 'series' },
  { to: '/anime', key: 'nav.anime', icon: 'anime' },
  { to: '/news', key: 'nav.news', icon: 'news' },
];

const NAV = ALL_NAV.filter((item) => newsEnabled || item.to !== '/news');

// Rounded pills: the page you are on is filled, the others light up when you point at them.
const linkClass = ({ isActive }: { isActive: boolean }) =>
  `rounded-full px-4 py-2 text-sm font-medium transition-[background-color,color] duration-200 ${
    isActive ? 'bg-accent/15 text-accent' : 'text-muted hover:bg-white/5 hover:text-text'
  }`;

export function Layout() {
  const { t } = useI18n();
  useProfileLanguageSync();
  // The tab icon wears the Santa hat too.
  const christmas = useChristmas();
  useEffect(() => {
    const link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!link || !christmas) return;
    const original = link.href;
    link.href = christmasFaviconHref();
    return () => void (link.href = original);
  }, [christmas]);
  const { pathname } = useLocation();
  // The bar gets a shadow once the page has moved, so it reads as floating over the content.
  const [scrolled, setScrolled] = useState(false);
  // Scrolling down tucks the bar away for more room; scrolling up brings it straight back.
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      setScrolled(y > 8);
      if (Math.abs(y - last) > 8) {
        setHidden(y > last && y > 160);
        last = y;
      }
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <PlayerProvider>
      <div className="flex min-h-dvh flex-col">
        <ScrollRestoration />
        <Snowfall />
        <header
          className={`border-border/60 sticky top-0 z-40 border-b backdrop-blur transition-[background-color,box-shadow,transform] duration-300 ${
            scrolled ? 'bg-bg/95 shadow-lg shadow-black/40' : 'bg-bg/70'
          } ${hidden ? '-translate-y-full' : ''}`}
        >
          <ChristmasLights />
          <div className="mx-auto flex h-16 max-w-screen-2xl items-center gap-4 px-4 lg:px-8">
            <NavLink to="/home" className="text-text flex items-center gap-2 font-semibold">
              <PotatoLogo className="size-8" />
              <span className="hidden sm:inline">{t('app.name')}</span>
              <BetaBadge />
            </NavLink>

            <nav aria-label={t('nav.main')} className="hidden flex-1 items-center gap-1 md:flex">
              {NAV.map((item) => (
                <NavLink key={item.to} to={item.to} end={item.to === '/home'} className={linkClass}>
                  {t(item.key)}
                </NavLink>
              ))}
            </nav>

            <div className="ml-auto flex items-center gap-2">
              <SearchBox />
              <ProfileMenu />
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
        <DesktopUpdateBanner />

        {/* Mobile bottom tab bar */}
        <nav
          aria-label={t('nav.main')}
          style={{ gridTemplateColumns: `repeat(${NAV.length + 1}, minmax(0, 1fr))` }}
          className="border-border/60 bg-bg/95 fixed inset-x-0 bottom-0 z-40 grid border-t pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
        >
          {[...NAV, { to: '/search', key: 'nav.search' as const, icon: 'search' as const }].map(
            (item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/home'}
                className={({ isActive }) =>
                  `group flex min-h-14 flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
                    isActive ? 'text-accent' : 'text-muted'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <span
                      className={`grid h-7 w-12 place-items-center rounded-full transition-[background-color,transform] duration-300 group-active:scale-90 ${
                        isActive ? 'bg-accent/15' : ''
                      }`}
                    >
                      <NavIcon name={item.icon} className="size-5" />
                    </span>
                    <span className="max-w-full truncate px-0.5">{t(item.key)}</span>
                  </>
                )}
              </NavLink>
            ),
          )}
        </nav>
      </div>
    </PlayerProvider>
  );
}
