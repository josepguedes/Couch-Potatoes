import { useEffect } from 'react';
import { Link, NavLink, Outlet, ScrollRestoration, useLocation } from 'react-router-dom';
import { usePcLook } from '@/app/pcLook';
import { NavIcon, type NavIconName } from '@/components/NavIcons';
import { PotatoLogo } from '@/components/PotatoLogo';
import { ProfileMenu } from '@/components/ProfileMenu';
import { useAddonAutoRefresh } from '@/features/addons/useAddonRefresh';
import { BarLight, SiteLight } from '@/features/landing/SiteLight';
import { useProfileLanguageSync } from '@/features/profiles/hooks';
import type { MessageKey } from '@/i18n/en';
import { useI18n } from '@/i18n/i18n';
import { onPhone } from '@/lib/phone';
import { useAdminStats } from './hooks';

const ALL: { to: string; key: MessageKey; sub: MessageKey; icon: NavIconName; end?: boolean }[] = [
  { to: '/admin', key: 'admin.nav.users', sub: 'admin.sub.users', icon: 'people', end: true },
  { to: '/admin/support', key: 'admin.nav.support', sub: 'admin.sub.support', icon: 'mail' },
  { to: '/admin/addons', key: 'admin.nav.addons', sub: 'admin.sub.addons', icon: 'addon' },
  { to: '/admin/themes', key: 'admin.nav.themes', sub: 'admin.sub.themes', icon: 'palette' },
  { to: '/admin/status', key: 'admin.nav.status', sub: 'admin.sub.status', icon: 'search' },
  {
    to: '/admin/sections',
    key: 'admin.nav.sections',
    sub: 'admin.sub.sections',
    icon: 'maintenance',
  },
  { to: '/admin/diagnose', key: 'admin.nav.diagnose', sub: 'admin.sub.diagnose', icon: 'search' },
];

const back =
  'bg-accent text-bg flex items-center justify-center gap-2 rounded-full text-sm font-semibold whitespace-nowrap transition-transform hover:brightness-110 active:scale-95';

/** Back office shell: a quiet top bar, a side menu on a computer, a tab bar on a phone. */
export function AdminLayout() {
  const { t } = useI18n();
  usePcLook();
  useProfileLanguageSync();
  useAddonAutoRefresh();
  const { data: stats } = useAdminStats();
  const { pathname } = useLocation();
  const current =
    ALL.find((n) => (n.end ? pathname === n.to : pathname.startsWith(n.to))) ?? ALL[0]!;
  const chat = pathname.startsWith('/admin/chat');
  const title = t(chat ? 'chat.title' : current.key);
  useEffect(() => {
    const before = document.title;
    document.title = `${title} · ${t('admin.title')} · Couch Potatoes`;
    return () => void (document.title = before);
  }, [title, t]);
  const badge = (n: boolean | undefined) =>
    n && stats?.pending ? (
      <span className="bg-accent text-bg min-w-5 rounded-full px-1.5 text-center text-[11px] font-bold">
        {stats.pending}
      </span>
    ) : null;

  return (
    <div className="relative isolate flex min-h-dvh flex-col">
      <ScrollRestoration />
      <SiteLight />
      <header
        className={`sticky top-0 z-40 ${onPhone ? 'border-border/60 bg-bg/85 border-b backdrop-blur' : ''}`}
      >
        {!onPhone && <BarLight />}
        <div className="app:h-18 mx-auto flex h-14 w-full max-w-7xl items-center gap-3 px-4 lg:px-8">
          <Link to="/admin" className="flex items-center gap-2 font-semibold">
            <PotatoLogo className="size-7" />
            <span>{t('admin.title')}</span>
          </Link>
          <div className="ml-auto flex items-center gap-1 sm:gap-3">
            <Link to="/" className={`${back} min-h-10 px-4`}>
              ← {t('admin.backToSite')}
            </Link>
            <ProfileMenu variant="public" />
          </div>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-7xl flex-1 gap-8 px-4 py-6 pb-28 lg:px-8 lg:pb-10">
        <aside className="hidden w-56 shrink-0 lg:block">
          <nav
            aria-label={t('admin.title')}
            className="cp-panel sticky top-24 flex flex-col gap-1 p-2"
          >
            <Link to="/" className={`${back} mb-2 min-h-12 px-4`}>
              ← {t('admin.backToSite')}
            </Link>
            {ALL.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                end={n.end}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-2xl px-3.5 py-3 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-text/12 text-accent'
                      : 'text-muted hover:bg-text/8 hover:text-text'
                  }`
                }
              >
                <NavIcon name={n.icon} className="size-5 shrink-0" />
                <span className="flex-1">{t(n.key)}</span>
                {badge(n.end)}
              </NavLink>
            ))}
          </nav>
        </aside>
        <main className="min-w-0 flex-1">
          <header className="mb-6">
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
            {!chat && <p className="text-muted mt-1 text-sm">{t(current.sub)}</p>}
          </header>
          <Outlet />
        </main>
      </div>

      {/* Phone: tabs at the thumb */}
      <nav
        aria-label={t('admin.title')}
        style={{ gridTemplateColumns: `repeat(${ALL.length}, minmax(0, 1fr))` }}
        className="border-border/60 bg-bg/95 app:bg-bg/80 fixed inset-x-0 bottom-0 z-40 grid border-t pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
      >
        {ALL.map((n) => (
          <NavLink
            key={n.to}
            to={n.to}
            end={n.end}
            className={({ isActive }) =>
              `relative flex min-h-14 flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
                isActive ? 'text-accent' : 'text-muted'
              }`
            }
          >
            <NavIcon name={n.icon} className="size-5" />
            <span className="max-w-full truncate px-0.5">{t(n.key)}</span>
            {n.end && stats?.pending ? (
              <span className="bg-accent text-bg absolute top-1.5 right-1/4 min-w-4 rounded-full px-1 text-center text-[10px] font-bold">
                {stats.pending}
              </span>
            ) : null}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
