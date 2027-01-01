import { Suspense, useEffect } from 'react';
import { NavLink, Outlet, ScrollRestoration, useLocation } from 'react-router-dom';
import { PageLoader } from '@/components/ui/LogoLoader';
import { NavIcon } from '@/components/NavIcons';
import { MemberNotice } from '@/features/access/chat/MemberNotice';
import { ChristmasNews } from '@/features/christmas/ChristmasNews';
import { Snowfall } from '@/features/christmas/Snowfall';
import { useThisPlatformDown } from '@/features/status/hooks';
import { currentPlatform, isApp } from '@/features/status/platforms';
import { WebDown } from '@/features/status/StatusModal';
import { ServerNotice } from '@/features/themes/ServerNotice';
import { DesktopUpdateBanner } from '@/features/themes/DesktopUpdateBanner';
import { inDesktopApp, newsEnabled } from '@/lib/desktop';
import { onPhone } from '@/lib/phone';
import type { NavIconName } from '@/components/NavIcons';
import type { MessageKey } from '@/i18n/en';
import { useAddonAutoRefresh } from '@/features/addons/useAddonRefresh';
import { usePcLook } from './pcLook';
import { PcSearch } from './PcSearch';
import { PcSidebar, type NavEntry } from './PcSidebar';
import { PhoneHeader, PhoneTabs } from './PhoneChrome';
import { useReadyPlayer, useReadySections } from './readyPlayer';
import { testSpeed } from '@/features/player/speedTest';
import { PlayerProvider } from '@/features/player/PlayerProvider';
import { useMyProfile, useProfileLanguageSync } from '@/features/profiles/hooks';
import { useI18n } from '@/i18n/i18n';
import { useViewers } from '@/features/viewers/context';
import { ViewerPicker } from '@/features/viewers/ViewerPicker';

type Item = { to: string; key: MessageKey; icon: NavIconName };

/** What you watch: one place for each kind. */
const MAIN: Item[] = [
  { to: '/home', key: 'nav.home', icon: 'home' },
  { to: '/movies', key: 'nav.movies', icon: 'movies' },
  { to: '/series', key: 'nav.series', icon: 'series' },
  { to: '/anime', key: 'nav.anime', icon: 'anime' },
  { to: '/sports', key: 'nav.sports', icon: 'sports' },
  ...(newsEnabled ? [{ to: '/news', key: 'nav.news', icon: 'news' } as Item] : []),
];
/** Live TV is for the owner's account only, for now: placed after sport. */
const TV: Item = { to: '/channels', key: 'nav.tv', icon: 'tv' };
const sectionsFor = (owner: boolean): NavEntry[] => [
  ...MAIN.flatMap((item) => (owner && item.to === '/sports' ? [item, TV] : [item])),
  /** A computer's side bar: that, plus what is yours. */
  { to: '/library', key: 'nav.libraryShort', icon: 'later' },
];
const MOBILE: Item[] = [
  ...MAIN.slice(0, 5),
  { to: '/library', key: 'nav.library', icon: 'later' },
  { to: '/search', key: 'nav.search', icon: 'search' },
];

export function Layout() {
  const { t } = useI18n();
  usePcLook();
  useProfileLanguageSync();
  const owner = useMyProfile().data?.role === 'owner';
  useReadyPlayer(onPhone);
  useReadySections();
  useAddonAutoRefresh();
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
  const down = useThisPlatformDown();
  // The website's web app is switched off; the apps have their own block, further out.
  if (down && !isApp(currentPlatform())) return <WebDown />;
  return (
    <PlayerProvider>
      <div className="relative min-h-dvh">
        <ScrollRestoration />
        <Snowfall />
        {needsPick && <ViewerPicker />}

        {onPhone && <PhoneHeader />}
        {!onPhone && <PcSidebar items={sectionsFor(owner)} />}
        {/* Films and series only: sport has its own search. */}
        {!onPhone && pathname !== '/sports' && pathname !== '/channels' && <PcSearch />}

        <main className="phone:pt-8 phone:pb-[calc(5.5rem+env(safe-area-inset-bottom))] pc:pt-10 pc:md:pt-24 pc:md:pb-20 pc:md:pl-22 pc:lg:pr-10 pc:lg:pl-28 w-full px-4 py-4 pb-28 lg:px-8 lg:pb-10">
          <Suspense fallback={<PageLoader />}>
            {/* Each page eases in when you move between them. */}
            <div
              key={pathname}
              className="phone:animate-[cp-late_.15s_ease-out] animate-[cp-appear_.4s_cubic-bezier(.22,1,.36,1)]"
            >
              <Outlet />
            </div>
          </Suspense>
        </main>

        <MemberNotice />
        <ServerNotice />
        <DesktopUpdateBanner />
        {inDesktopApp && <ChristmasNews />}

        {/* A small window: tabs at the bottom */}
        {onPhone && <PhoneTabs owner={owner} />}
        {!onPhone && (
          <nav
            aria-label={t('nav.main')}
            style={{ gridTemplateColumns: `repeat(${MOBILE.length}, minmax(0, 1fr))` }}
            className="cp-glass fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 grid rounded-3xl md:hidden"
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
