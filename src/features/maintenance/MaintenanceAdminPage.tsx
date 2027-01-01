import { NavIcon } from '@/components/NavIcons';
import { useI18n } from '@/i18n/i18n';
import { useSectionStates, useSetSection } from './hooks';
import { SECTIONS } from './sections';

/** Back office: the sections of the app, each with a switch for maintenance. */
export function MaintenanceAdminPage() {
  const { t } = useI18n();
  const { data } = useSectionStates();
  const set = useSetSection();
  return (
    <div className="flex max-w-2xl flex-col gap-4">
      <p className="text-muted text-sm">{t('maintenance.admin.about')}</p>
      <ul className="cp-panel divide-border divide-y">
        {SECTIONS.map(({ id, label }) => {
          const under = data?.[id] === 'maintenance';
          return (
            <li key={id} className="flex items-center gap-4 p-4">
              <NavIcon name={id} className="text-muted size-5" />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{t(label)}</p>
                <p className={`text-sm ${under ? 'text-accent' : 'text-muted'}`}>
                  {t(under ? 'maintenance.state.under' : 'maintenance.state.open')}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={under}
                aria-label={t('maintenance.switch', { section: t(label) })}
                disabled={set.isPending && set.variables?.id === id}
                onClick={() => set.mutate({ id, status: under ? 'open' : 'maintenance' })}
                className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
                  under ? 'bg-accent' : 'bg-surface-2 border-border border'
                }`}
              >
                <span
                  className={`absolute top-0.5 left-0.5 size-6 rounded-full bg-white shadow transition-transform ${
                    under ? 'translate-x-5' : ''
                  }`}
                />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
