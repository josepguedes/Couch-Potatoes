import { PageHeader } from '@/features/landing/ui';
import { IconBadge } from '@/features/landing/cards';
import { useI18n } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/en';
import type { Platform } from '@/lib/database.types';
import { stateOf, usePlatformStatuses } from './hooks';
import { PLATFORMS } from './platforms';

const ICON: Record<Platform, string> = { web: '🌐', desktop: '💻', mobile: '📱', tv: '📺' };

/** A dot that pulses while things are fine, and sits still, red, when they are not. */
function Dot({ down }: { down: boolean }) {
  return (
    <span className="relative flex size-2.5">
      {!down && (
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400/60" />
      )}
      <span
        className={`relative inline-flex size-2.5 rounded-full ${down ? 'bg-red-400' : 'bg-emerald-400'}`}
      />
    </span>
  );
}

/** Public: how each way of watching is doing right now. */
export function StatusPage() {
  const { t, lang } = useI18n();
  const { data } = usePlatformStatuses();
  const downCount = PLATFORMS.filter((id) => stateOf(data, id) === 'down').length;
  const summary: MessageKey =
    downCount === 0
      ? 'status.all.up'
      : downCount === PLATFORMS.length
        ? 'status.all.down'
        : 'status.some.down';
  const updated = data?.length
    ? new Date(Math.max(...data.map((s) => Date.parse(s.updated_at) || 0)))
    : null;

  return (
    <>
      <PageHeader title={'status.title' as MessageKey} sub={'status.sub' as MessageKey} />
      <section className="mx-auto flex max-w-2xl flex-col gap-4 px-4 pb-24 sm:px-8">
        <div
          className={`flex items-center gap-4 rounded-3xl border p-5 sm:p-6 ${
            downCount === 0
              ? 'border-emerald-400/30 bg-emerald-500/10'
              : 'border-red-400/30 bg-red-500/10'
          }`}
        >
          <Dot down={downCount > 0} />
          <div className="min-w-0 flex-1">
            <div className="text-lg font-bold">{t(summary)}</div>
            {downCount > 0 && <p className="text-muted mt-0.5 text-sm">{t('down.body')}</p>}
          </div>
        </div>

        <ul className="flex flex-col gap-3">
          {PLATFORMS.map((id) => {
            const down = stateOf(data, id) === 'down';
            return (
              <li
                key={id}
                className="cp-panel flex flex-wrap items-center gap-x-4 gap-y-3 p-4 sm:flex-nowrap sm:p-5"
              >
                <IconBadge>{ICON[id]}</IconBadge>
                <div className="min-w-0 flex-1 basis-40">
                  <div className="text-lg font-semibold">
                    {t(`status.platform.${id}` as MessageKey)}
                  </div>
                  <div className="text-muted text-sm">
                    {t(`status.platform.${id}.about` as MessageKey)}
                  </div>
                </div>
                <span
                  className={`inline-flex shrink-0 items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold max-sm:ml-16 ${
                    down ? 'bg-red-500/15 text-red-300' : 'bg-emerald-500/15 text-emerald-300'
                  }`}
                >
                  <Dot down={down} />
                  {t(down ? 'status.down' : 'status.operational')}
                </span>
              </li>
            );
          })}
        </ul>

        {updated && (
          <p className="text-muted mt-2 text-center text-xs">
            {t('status.updated', {
              when: updated.toLocaleString(lang === 'pt' ? 'pt-PT' : 'en-GB', {
                dateStyle: 'medium',
                timeStyle: 'short',
              }),
            })}
          </p>
        )}
      </section>
    </>
  );
}
