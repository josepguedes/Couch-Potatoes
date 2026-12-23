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
import { ServerNotice } from '@/features/themes/ServerNotice';
import { DesktopUpdateBanner } from '@/features/themes/DesktopUpdateBanner';
import { newsEnabled } from '@/lib/desktop';
import { onPhone } from '@/lib/phone';
import { PhoneHeader, PhoneTabs } from './PhoneChrome';
import { useReadyPlayer, useReadySections } from './readyPlayer';
import { testSpeed } from '@/features/player/speedTest';
import { PlayerProvider } from '@/features/player/PlayerProvider';
import { useProfileLanguageSync } from '@/features/profiles/hooks';
import type { MessageKey } from '@/i18n/en';
import { useI18n } from '@/i18n/i18n';
import { useViewers } from '@/features/viewers/context';
import { ViewerPicker } from '@/features/viewers/ViewerPicker';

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
  `group flex min-h-11 items-center gap-3 rounded-2xl px-4 text-[15px] font-semibold transition-colors ${
    isActive
      ? 'bg-accent text-bg shadow-lg shadow-accent/20'
      : 'text-muted hover:bg-white/5 hover:text-text'
  }`;

export function Layout() {
  const { t } = useI18n();
  useProfileLanguageSync();
  useReadyPlayer(onPhone);
  useReadySections(onPhone);
  // Measure the connection once the first screen is up, and again when the network changes.
  useEffect(() => {
    const first = setTimeout(() => void testSpeed(), 3000);
    const changed = () => void testSpeed(true);
    const conn = (navigator as Navigator & { connection?: EventTarget }).connection;
    conn?.addEventListener('change', changed);
    window.addEventListener('online', changed);
    return () => {
      clearTimeout(first);
      conn?.removeEventListener('change', changed);
      window.removeEventListener('online', changed);
    };
  }, []);
  const { pathname } = useLocation();
  const { needsPick } = useViewers();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const onHome = pathname === '/home';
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
        {needsPick && <ViewerPicker />}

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
          <div className="flex h-16 items-center justify-between gap-2 px-5">
            <Link to="/home" className="flex items-center gap-2.5 font-extrabold tracking-tight">
              <PotatoLogo className="size-8" />
              <span>{t('app.name')}</span>
            </Link>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label={t('common.close')}
              className="text-muted hover:text-text grid size-9 place-items-center rounded-full hover:bg-white/10"
            >
              ✕
            </button>
          </div>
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

        {onPhone && <PhoneHeader />}
        {!onPhone && (
          <header
            className={`sticky top-0 z-30 transition-[background-color,box-shadow,backdrop-filter] duration-300 ${
              scrolled || !onHome
                ? 'bg-bg/95 shadow-lg shadow-black/30'
                : 'bg-gradient-to-b from-black/70 to-transparent'
            }`}
          >
            <ChristmasLights />
            <div className="flex h-16 w-full items-center gap-3 px-4 lg:px-8">
              <button
                type="button"
                onClick={() => setOpen(true)}
                aria-label={t('nav.menu')}
                aria-expanded={open}
                className="grid size-11 shrink-0 place-items-center rounded-full bg-white/10 transition-[background-color,transform] hover:bg-white/20 active:scale-90"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="size-6"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                >
                  <path d="M4 7h16M4 12h16M4 17h10" />
                </svg>
              </button>
              <Link to="/home" className="flex items-center gap-2 font-extrabold tracking-tight">
                <PotatoLogo className="size-8" />
                <span className="hidden sm:inline">{t('app.name')}</span>
                <BetaBadge />
              </Link>
              <div className="ml-auto flex items-center gap-2">
                <SearchBox />
                <ProfileMenu />
              </div>
            </div>
          </header>
        )}

        <main className="phone:pt-8 phone:pb-[calc(5.5rem+env(safe-area-inset-bottom))] w-full px-4 py-4 pb-28 lg:px-8 lg:pb-10">
          <Suspense fallback={<PageLoader />}>
            {/* Each page eases in when you move between them. */}
            <div
              key={pathname}
              className="phone:animate-[cp-late_.15s_ease-out] animate-[cp-appear_.35s_ease-out]"
            >
              <Outlet />
            </div>
          </Suspense>
        </main>

        <ServerNotice />
        <DesktopUpdateBanner />

        {/* A small window: tabs at the bottom */}
        {onPhone && <PhoneTabs />}
        {!onPhone && (
          <nav
            aria-label={t('nav.main')}
            style={{ gridTemplateColumns: `repeat(${MOBILE.length}, minmax(0, 1fr))` }}
            className="border-border/60 bg-bg/95 fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 grid rounded-3xl border shadow-2xl shadow-black/60 lg:hidden"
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
        )}
      </div>
    </PlayerProvider>
  );
}
