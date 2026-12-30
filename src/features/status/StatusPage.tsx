import { PageHeader } from '@/features/landing/ui';
import { useI18n } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/en';
import { stateOf, usePlatformStatuses } from './hooks';
import { PLATFORMS } from './platforms';

/** Public: how each way of watching is doing right now. */
export function StatusPage() {
  const { t } = useI18n();
  const { data } = usePlatformStatuses();
  return (
    <>
      <PageHeader title={'status.title' as MessageKey} sub={'status.sub' as MessageKey} />
      <section className="mx-auto flex max-w-2xl flex-col gap-3 px-4 pb-20 sm:px-8">
        {PLATFORMS.map((id) => {
          const down = stateOf(data, id) === 'down';
          return (
            <div key={id} className="cp-panel flex items-center justify-between gap-4 p-5">
              <span className="text-lg font-semibold">
                {t(`status.platform.${id}` as MessageKey)}
              </span>
              <span
                className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  down ? 'bg-red-500/15 text-red-300' : 'bg-emerald-500/15 text-emerald-300'
                }`}
              >
                {t(down ? 'status.down' : 'status.operational')}
              </span>
            </div>
          );
        })}
      </section>
    </>
  );
}
