import { useI18n } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/en';
import { stateOf, usePlatformStatuses, useUpdateStatus } from './hooks';
import { PLATFORMS } from './platforms';

/** Back office: switch a platform off (everyone sees the apology) or back on. */
export function StatusAdminPage() {
  const { t } = useI18n();
  const { data } = usePlatformStatuses();
  const update = useUpdateStatus();
  return (
    <div className="flex max-w-2xl flex-col gap-3">
      <p className="text-muted text-sm">{t('status.admin.hint')}</p>
      {PLATFORMS.map((id) => {
        const down = stateOf(data, id) === 'down';
        const label = t(`status.platform.${id}` as MessageKey);
        return (
          <div key={id} className="cp-panel flex items-center justify-between gap-4 p-5">
            <div>
              <div className="font-semibold">{label}</div>
              <div className={`text-xs ${down ? 'text-red-300' : 'text-emerald-300'}`}>
                {t(down ? 'status.down' : 'status.operational')}
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={down}
              aria-label={label}
              onClick={() => update.mutate({ id, status: down ? 'operational' : 'down' })}
              className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
                down ? 'bg-red-500' : 'bg-surface-2 border-border border'
              }`}
            >
              <span
                className={`absolute top-0.5 left-0.5 size-6 rounded-full bg-white shadow transition-transform ${
                  down ? 'translate-x-5' : ''
                }`}
              />
            </button>
          </div>
        );
      })}
    </div>
  );
}
