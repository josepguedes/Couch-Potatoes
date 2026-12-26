import { Link, NavLink, useLocation } from 'react-router-dom';
import { BetaBadge } from '@/components/BetaBadge';
import type { NavIconName } from '@/components/NavIcons';
import { PotatoLogo } from '@/components/PotatoLogo';
import { ProfileMenu } from '@/components/ProfileMenu';
import type { MessageKey } from '@/i18n/en';
import { useI18n } from '@/i18n/i18n';
import { TvButton } from '@/features/cast/TvButton';
import { SideIcon, SideName } from './SideIcon';
import { useViewers } from '@/features/viewers/context';
import { ViewerAvatar } from '@/features/viewers/ViewerAvatar';

export type NavEntry = { to: string; key: MessageKey; icon: NavIconName };

/**
 * The left edge of the app on a computer: an icon for each section, whose name shows under it
 * when pointed at, with who is watching at the bottom and the account in the opposite corner. A narrow window has tabs at the bottom
 * instead (see `Layout`) and keeps only the logo and the profile, on top.
 */
export function PcSidebar({ items }: { items: NavEntry[] }) {
  const { t } = useI18n();
  const { pathname } = useLocation();
  const at = items.findIndex((i) => pathname === i.to || pathname.startsWith(`${i.to}/`));

  return (
    <>
      <header className="flex h-20 items-center justify-between px-4 md:hidden">
        <Logo />
        <div className="flex items-center gap-2">
          <TvButton className="grid size-10 place-items-center rounded-full" />
          <ProfileMenu />
        </div>
      </header>
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-18 flex-col items-center justify-between py-5 md:flex">
        {/* No colour and no edge: what is behind just goes out of focus, less and less. */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-y-0 left-0 -z-10 w-24 [mask-image:linear-gradient(to_right,#000_55%,transparent)] backdrop-blur-xl"
        />
        <Logo />
        <nav aria-label={t('nav.main')} className="flex flex-col items-center gap-1">
          <div className="relative flex flex-col gap-1">
            {/* A light that slides to the open section (one step: a button and its gap). */}
            <span
              aria-hidden
              style={{ transform: `translateY(${Math.max(0, at) * 3.75}rem)` }}
              className={`bg-text/12 absolute top-0 left-0 size-14 rounded-2xl transition-[transform,opacity] duration-450 ease-[cubic-bezier(.22,1,.36,1)] ${
                at < 0 ? 'opacity-0' : ''
              }`}
            />
            {items.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                aria-label={t(item.key)}
                className={({ isActive }) =>
                  `group/side hover:bg-text/10 relative grid size-14 place-items-center rounded-2xl transition-[color,background-color,scale] duration-200 active:scale-90 ${
                    isActive ? 'text-accent' : 'text-text/80 hover:text-text'
                  }`
                }
              >
                <SideIcon icon={item.icon} name={t(item.key)} />
              </NavLink>
            ))}
          </div>
        </nav>
        <SwitchViewer />
      </aside>
      {/* The account, level with the search. */}
      <div className="fixed top-5 right-4 z-40 hidden h-10 items-center md:flex lg:right-10">
        <TvButton className="hover:bg-text/10 mr-2 grid size-10 place-items-center rounded-full transition-colors" />
        <ProfileMenu corner />
      </div>
    </>
  );
}

/** Who is watching: opens the choice of viewer. */
function SwitchViewer() {
  const { t } = useI18n();
  const { active, switchViewer } = useViewers();
  if (!active) return <span className="size-14" />;
  return (
    <button
      type="button"
      onClick={switchViewer}
      aria-label={`${t('viewers.switch')} (${active.name})`}
      className="group/side text-text hover:bg-text/10 relative grid size-14 place-items-center rounded-2xl transition-[background-color,scale] duration-200 active:scale-90"
    >
      <span className="transition-[translate,scale] duration-200 group-hover/side:-translate-y-2 group-hover/side:scale-80 group-focus-visible/side:-translate-y-2 group-focus-visible/side:scale-80">
        <ViewerAvatar viewer={active} className="size-9" />
      </span>
      <SideName>{t('viewers.switchShort')}</SideName>
    </button>
  );
}

function Logo() {
  const { t } = useI18n();
  return (
    <Link
      to="/home"
      aria-label={t('app.name')}
      title={t('app.name')}
      className="flex items-center gap-2 md:flex-col"
    >
      <PotatoLogo className="cp-still size-10 shrink-0" />
      <BetaBadge />
    </Link>
  );
}
