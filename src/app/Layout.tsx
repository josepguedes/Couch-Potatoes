import { Suspense, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, ScrollRestoration, useLocation } from 'react-router-dom';
import { PageLoader } from '@/components/ui/LogoLoader';
import { NavIcon, type NavIconName } from '@/components/NavIcons';
import { ProfileMenu } from '@/components/ProfileMenu';
import { SearchBox } from '@/components/SearchBox';
import { BetaBadge } from '@/components/BetaBadge';
import { PotatoLogo } from '@/components/PotatoLogo';
import { ChristmasLights } from '@/features/christmas/ChristmasLights';
import { Snowfall } from '@/features/christmas/Snowfall';
import { DesktopUpdateBanner } from '@/features/themes/DesktopUpdateBanner';
import { newsEnabled } from '@/lib/desktop';
import { PlayerProvider } from '@/features/player/PlayerProvider';
import { useProfileLanguageSync } from '@/features/profiles/hooks';
import type { MessageKey } from '@/i18n/en';
import { useI18n } from '@/i18n/i18n';

type Item = { to: string; key: MessageKey; icon: NavIconName };

/** What you watch: one place for each kind, plus what is yours. */
const MAIN: Item[] = [
  { to: '/home', key: 'nav.home', icon: 'home' },
  { to: '/movies', key: 'nav.movies', icon: 'movies' },
  { to: '/series', key: 'nav.series', icon: 'series' },
  { to: '/anime', key: 'nav.anime', icon: 'anime' },
  ...(newsEnabled ? [{ to: '/news', key: 'nav.news', icon: 'news' } as Item] : []),
];
const YOURS: Item[] = [
  { to: '/library', key: 'nav.library', icon: 'later' },
  { to: '/coming-soon', key: 'nav.comingSoon', icon: 'soon' },
];
const MOBILE: Item[] = [
  ...MAIN.slice(0, 4),
  { to: '/library', key: 'nav.library', icon: 'later' },
  { to: '/search', key: 'nav.search', icon: 'search' },
];

const side = ({ isActive }: { isActive: boolean }) =>
  `group flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold transition-colors ${
    isActive ? 'bg-accent text-bg' : 'text-muted hover:bg-white/5 hover:text-text'
  }`;

export function Layout() {
  const { t } = useI18n();
  useProfileLanguageSync();
  const { pathname } = useLocation();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const group = (items: Item[]) =>
    items.map((item) => (
      <NavLink key={item.to} to={item.to} end={item.to === '/home'} className={side}>
        <NavIcon name={item.icon} className="size-5" />
        {t(item.key)}
      </NavLink>
    ));

  return (
    <PlayerProvider>
      <div className="min-h-dvh">
        <ScrollRestoration />
        <Snowfall />

        {/* The menu stays hidden until asked for: the logo in the bar opens it. */}
        {open && (
          <div
            className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm"
            onClick={() => setOpen(false)}
            aria-hidden
          />
        )}
        <aside
          aria-label={t('nav.main')}
          aria-hidden={!open}
          inert={!open}
          onClick={(e) => (e.target as HTMLElement).closest('a') && setOpen(false)}
          className={`border-border/60 bg-bg fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col border-r shadow-2xl shadow-black/60 transition-transform duration-300 ${
            open ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          <Link to="/home" className="flex h-16 items-center gap-2.5 px-5 font-semibold">
            <PotatoLogo className="size-8" />
            <span>{t('app.name')}</span>
            <BetaBadge />
          </Link>
          <nav className="flex flex-1 flex-col gap-1 overflow-y-auto px-3 py-2">
            {group(MAIN)}
            <div className="bg-border/60 my-3 h-px" />
            {group(YOURS)}
          </nav>
          <div className="border-border/60 border-t p-3">
            <NavLink to="/help" className={side}>
              <NavIcon name="help" className="size-5" />
              {t('nav.help')}
            </NavLink>
          </div>
        </aside>

        <header
          className={`sticky top-0 z-30 backdrop-blur transition-[background-color,box-shadow] duration-300 ${
            scrolled ? 'bg-bg/95 shadow-lg shadow-black/40' : 'bg-bg/60'
          }`}
        >
          <ChristmasLights />
          <div className="mx-auto flex h-16 max-w-[1700px] items-center gap-3 px-4 lg:px-8">
            <button
              type="button"
              onClick={() => setOpen(true)}
              aria-label={t('nav.main')}
              className="flex items-center gap-2 rounded-xl py-1 pr-3 pl-1 font-semibold transition-colors hover:bg-white/5"
            >
              <PotatoLogo className="size-8" />
              <span className="hidden sm:inline">{t('app.name')}</span>
              <BetaBadge />
            </button>
            <div className="ml-auto flex items-center gap-2">
              <SearchBox />
              <ProfileMenu />
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1700px] px-4 py-4 pb-24 lg:px-8 lg:pb-10">
          <Suspense fallback={<PageLoader />}>
            {/* Each page eases in when you move between them. */}
            <div key={pathname} className="animate-[cp-appear_.35s_ease-out]">
              <Outlet />
            </div>
          </Suspense>
        </main>

        <DesktopUpdateBanner />

        {/* Phone: tabs at the thumb */}
        <nav
          aria-label={t('nav.main')}
          style={{ gridTemplateColumns: `repeat(${MOBILE.length}, minmax(0, 1fr))` }}
          className="border-border/60 bg-bg/95 fixed inset-x-0 bottom-0 z-40 grid border-t pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
        >
          {MOBILE.map((item) => (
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
          ))}
        </nav>
      </div>
    </PlayerProvider>
  );
}
