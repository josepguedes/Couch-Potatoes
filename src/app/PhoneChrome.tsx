import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { NavIcon, type NavIconName } from '@/components/NavIcons';
import { PotatoLogo } from '@/components/PotatoLogo';
import { ProfileMenu } from '@/components/ProfileMenu';
import { TvButton } from '@/features/cast/TvButton';
import { ChristmasLights } from '@/features/christmas/ChristmasLights';
import { Icon } from '@/features/player/icons';
import type { MessageKey } from '@/i18n/en';
import { useI18n } from '@/i18n/i18n';

/** What is one tap away on a phone; the rest is in the menu of the picture (ProfileMenu). */
const TABS: { to: string; key: MessageKey; icon: NavIconName }[] = [
  { to: '/home', key: 'nav.home', icon: 'home' },
  { to: '/movies', key: 'nav.movies', icon: 'movies' },
  { to: '/series', key: 'nav.series', icon: 'series' },
  { to: '/sports', key: 'nav.sports', icon: 'sports' },
  { to: '/library', key: 'nav.libraryShort', icon: 'later' },
];

/** Live TV, in the tabs of the owner's account only. */
const TV_TAB: (typeof TABS)[number] = { to: '/channels', key: 'nav.tv', icon: 'tv' };

const round =
  'grid size-10 shrink-0 place-items-center rounded-full transition-transform active:scale-90';

/** The top bar on a phone: under the clock, with a way back (the home screen app has none). */
export function PhoneHeader() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const onTab = [...TABS, TV_TAB].some((tab) => tab.to === pathname);
  const back = () => {
    const { idx } = (window.history.state ?? {}) as { idx?: number };
    if (idx) navigate(-1);
    else navigate('/home', { replace: true });
  };

  return (
    <>
      <div aria-hidden className="h-(--bar)" />
      <header className="cp-top fixed inset-x-0 top-0 z-30 flex h-(--bar) flex-col justify-end">
        {onTab && <ChristmasLights />}
        <div className="flex h-(--row) items-center gap-2 px-4">
          {onTab ? (
            <Link
              to="/home"
              className="flex items-center gap-2 text-lg font-extrabold tracking-tight"
            >
              <PotatoLogo className="size-8" />
              {t('app.name')}
            </Link>
          ) : (
            <button
              type="button"
              onClick={back}
              aria-label={t('player.back')}
              className={`${round} -ml-2`}
            >
              <Icon name="back" className="size-6" />
            </button>
          )}
          <div className="ml-auto flex items-center gap-1">
            <TvButton className={round} />
            {pathname !== '/search' && pathname !== '/sports' && pathname !== '/channels' && (
              <Link to="/search" aria-label={t('nav.search')} className={round}>
                <NavIcon name="search" className="size-6" />
              </Link>
            )}
            <ProfileMenu />
          </div>
        </div>
      </header>
    </>
  );
}

/** The tabs at the bottom edge, above the phone's own bar. */
export function PhoneTabs({ owner }: { owner: boolean }) {
  const { t } = useI18n();
  const { pathname } = useLocation();
  const tabs = owner ? TABS.flatMap((tab) => (tab.to === '/sports' ? [tab, TV_TAB] : [tab])) : TABS;
  return (
    <nav
      aria-label={t('nav.main')}
      className="cp-tabs fixed inset-x-0 bottom-0 z-40 grid pb-[env(safe-area-inset-bottom)]"
      style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}
    >
      {tabs.map((tab) => (
        <NavLink
          key={tab.to}
          to={tab.to}
          // The tab you are on takes you back to the top, as in any phone app.
          onClick={(e) => {
            if (pathname !== tab.to) return;
            e.preventDefault();
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className={({ isActive }) =>
            `flex h-14 flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-[color,transform] active:scale-90 ${
              isActive ? 'text-accent' : 'text-muted'
            }`
          }
        >
          <NavIcon name={tab.icon} className="size-6" />
          {t(tab.key)}
        </NavLink>
      ))}
    </nav>
  );
}
