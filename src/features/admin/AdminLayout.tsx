import { NavLink, Outlet } from 'react-router-dom';
import type { MessageKey } from '@/i18n/en';
import { useI18n } from '@/i18n/i18n';

const TABS: { to: string; key: MessageKey; end?: boolean }[] = [
  { to: '/admin', key: 'admin.tabs.members', end: true },
  { to: '/admin/addons', key: 'admin.tabs.addons' },
  { to: '/admin/themes', key: 'admin.tabs.themes' },
  { to: '/admin/diagnose', key: 'admin.tabs.diagnose' },
];

const tabClass = ({ isActive }: { isActive: boolean }) =>
  `-mb-px border-b-2 px-4 py-2 text-sm font-medium transition-colors ${
    isActive ? 'border-accent text-accent' : 'text-muted hover:text-text border-transparent'
  }`;

export function AdminLayout() {
  const { t } = useI18n();
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-8">
      <div className="flex flex-col gap-4">
        <div>
          <h1 className="text-3xl font-bold">{t('admin.title')}</h1>
          <p className="text-muted mt-1">{t('admin.subtitle')}</p>
        </div>
        <nav aria-label={t('admin.title')} className="border-border flex gap-1 border-b">
          {TABS.map((tab) => (
            <NavLink key={tab.to} to={tab.to} end={tab.end} className={tabClass}>
              {t(tab.key)}
            </NavLink>
          ))}
        </nav>
      </div>
      <Outlet />
    </div>
  );
}
