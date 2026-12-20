import { NavLink, Outlet } from 'react-router-dom';
import type { MessageKey } from '@/i18n/en';
import { useI18n } from '@/i18n/i18n';
import { useAdminStats } from './hooks';

const NAV: { to: string; key: MessageKey; icon: string; end?: boolean }[] = [
  { to: '/admin', key: 'admin.nav.users', icon: '👥', end: true },
  { to: '/admin/addons', key: 'admin.nav.addons', icon: '🧩' },
  { to: '/admin/themes', key: 'admin.nav.themes', icon: '🎨' },
  { to: '/admin/support', key: 'admin.nav.support', icon: '✉️' },
  { to: '/admin/diagnose', key: 'admin.nav.diagnose', icon: '🔎' },
];

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium whitespace-nowrap transition-colors ${
    isActive
      ? 'bg-accent/15 text-accent shadow-[inset_0_0_0_1px_rgb(245_181_68/0.35)]'
      : 'text-muted hover:bg-surface-2 hover:text-text'
  }`;

export function AdminLayout() {
  const { t } = useI18n();
  const { data: stats } = useAdminStats();

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 lg:flex-row lg:gap-8">
      <aside className="lg:w-60 lg:shrink-0">
        <div className="lg:sticky lg:top-24">
          <div className="mb-4 hidden lg:block">
            <h1 className="text-2xl font-bold">{t('admin.title')}</h1>
            <p className="text-muted mt-1 text-sm">{t('admin.subtitle')}</p>
          </div>
          <h1 className="mb-3 text-2xl font-bold lg:hidden">{t('admin.title')}</h1>
          <nav
            aria-label={t('admin.title')}
            className="border-border bg-surface flex gap-1 overflow-x-auto rounded-2xl border p-1.5 lg:flex-col"
          >
            {NAV.map((n) => (
              <NavLink key={n.to} to={n.to} end={n.end} className={linkClass}>
                <span aria-hidden>{n.icon}</span>
                <span className="flex-1">{t(n.key)}</span>
                {n.end && !!stats?.pending && (
                  <span className="bg-accent text-bg min-w-5 rounded-full px-1.5 text-center text-xs font-bold">
                    {stats.pending}
                  </span>
                )}
              </NavLink>
            ))}
          </nav>
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        <Outlet />
      </div>
    </div>
  );
}
