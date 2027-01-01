import { Outlet } from 'react-router-dom';
import { NavIcon } from '@/components/NavIcons';
import { PotatoLogo } from '@/components/PotatoLogo';
import { useI18n } from '@/i18n/i18n';
import type { SectionId } from '@/lib/database.types';
import { useMaintenance } from './hooks';
import { SECTIONS } from './sections';

/** What people see in place of a section under maintenance. */
export function MaintenanceNotice({ section }: { section: SectionId }) {
  const { t } = useI18n();
  const label = SECTIONS.find((s) => s.id === section)?.label;
  return (
    <div
      role="status"
      className="mx-auto flex min-h-[60dvh] max-w-md flex-col items-center justify-center gap-3 p-6 text-center"
    >
      <PotatoLogo className="size-16" />
      <h1 className="text-2xl font-semibold tracking-[-0.02em]">
        {t('maintenance.title', { section: label ? t(label) : section })}
      </h1>
      <p className="text-muted text-sm">{t('maintenance.about')}</p>
    </div>
  );
}

/**
 * The pages of a section: kept from everyone but admins while it is under maintenance, and
 * given back the moment it is opened again (the state is followed live).
 */
export function MaintenanceGate({ section }: { section: SectionId }) {
  const { t } = useI18n();
  const { down, admin } = useMaintenance(section);
  if (down) return <MaintenanceNotice section={section} />;
  return (
    <>
      {admin && (
        <p className="bg-accent/15 text-accent mb-4 flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium">
          <NavIcon name="maintenance" className="size-4" />
          {t('maintenance.adminNote')}
        </p>
      )}
      <Outlet />
    </>
  );
}
