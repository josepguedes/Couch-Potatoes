import { Link, NavLink, Outlet, ScrollRestoration, useLocation } from 'react-router-dom';
import { PotatoLogo } from '@/components/PotatoLogo';
import { ProfileMenu } from '@/components/ProfileMenu';
import { useProfileLanguageSync } from '@/features/profiles/hooks';
import type { MessageKey } from '@/i18n/en';
import { useI18n } from '@/i18n/i18n';
import { homePath } from '@/lib/desktop';
import { useAdminStats } from './hooks';

const NAV: { to: string; key: MessageKey; icon: string; end?: boolean }[] = [
  { to: '/admin', key: 'admin.nav.users', icon: '👥', end: true },
  { to: '/admin/support', key: 'admin.nav.support', icon: '✉️' },
  { to: '/admin/addons', key: 'admin.nav.addons', icon: '🧩' },
  { to: '/admin/themes', key: 'admin.nav.themes', icon: '🎨' },
  { to: '/admin/diagnose', key: 'admin.nav.diagnose', icon: '🔎' },
];

/** Back office shell: a quiet top bar, a side menu on a computer, a tab bar on a phone. */
export function AdminLayout() {
  const { t } = useI18n();
  useProfileLanguageSync();
  const { data: stats } = useAdminStats();
  const { pathname } = useLocation();
  const current =
    NAV.find((n) => (n.end ? pathname === n.to : pathname.startsWith(n.to))) ?? NAV[0]!;
  const badge = (n: boolean | undefined) =>
    n && stats?.pending ? (
      <span className="bg-accent text-bg min-w-5 rounded-full px-1.5 text-center text-[11px] font-bold">
        {stats.pending}
      </span>
    ) : null;

  return (
    <div className="flex min-h-dvh flex-col">
      <ScrollRestoration />
      <header className="border-border/60 bg-bg/85 sticky top-0 z-40 border-b backdrop-blur">
        <div className="mx-auto flex h-14 w-full max-w-7xl items-center gap-3 px-4 lg:px-8">
          <Link to="/admin" className="flex items-center gap-2 font-semibold">
            <PotatoLogo className="size-7" />
            <span>{t('admin.title')}</span>
          </Link>
          <div className="ml-auto flex items-center gap-1 sm:gap-3">
            <Link
              to={homePath}
              className="text-muted hover:text-text rounded-full px-3 py-2 text-sm font-medium transition-colors"
            >
              ← {t('admin.backToSite')}
            </Link>
            <ProfileMenu variant="public" />
          </div>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-7xl flex-1 gap-8 px-4 py-6 pb-28 lg:px-8 lg:pb-10">
        <aside className="hidden w-52 shrink-0 lg:block">
          <nav aria-label={t('admin.title')} className="sticky top-20 flex flex-col gap-1">
            {NAV.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                end={n.end}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-accent/15 text-accent'
                      : 'text-muted hover:bg-surface hover:text-text'
                  }`
                }
              >
                <span aria-hidden className="w-5 text-center">
                  {n.icon}
                </span>
                <span className="flex-1">{t(n.key)}</span>
                {badge(n.end)}
              </NavLink>
            ))}
          </nav>
        </aside>
        <main className="min-w-0 flex-1">
          <h1 className="mb-6 text-2xl font-bold tracking-tight sm:text-3xl">{t(current.key)}</h1>
          <Outlet />
        </main>
      </div>

      {/* Phone: tabs at the thumb */}
      <nav
        aria-label={t('admin.title')}
        style={{ gridTemplateColumns: `repeat(${NAV.length}, minmax(0, 1fr))` }}
        className="border-border/60 bg-bg/95 fixed inset-x-0 bottom-0 z-40 grid border-t pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
      >
        {NAV.map((n) => (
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
            <span aria-hidden className="text-lg leading-none">
              {n.icon}
            </span>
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
