import type { ReactNode } from 'react';
import { Card, IconBadge } from '@/features/landing/cards';
import { PageHeader } from '@/features/landing/ui';
import { useI18n } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/en';
import type { Platform } from '@/lib/database.types';
import { stateOf, usePlatformStatuses } from './hooks';
import { PLATFORMS } from './platforms';

const stroke = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.6,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const;

/** Thin line icons, one per platform. */
const ICON: Record<Platform, ReactNode> = {
  web: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3c2.6 2.7 3.9 5.7 3.9 9s-1.3 6.3-3.9 9c-2.6-2.7-3.9-5.7-3.9-9S9.4 5.7 12 3Z" />
    </>
  ),
  desktop: (
    <>
      <rect x="3" y="4" width="18" height="12" rx="2" />
      <path d="M8 20h8M12 16v4" />
    </>
  ),
  mobile: (
    <>
      <rect x="7" y="2.5" width="10" height="19" rx="2.5" />
      <path d="M11 18.5h2" />
    </>
  ),
  tv: (
    <>
      <rect x="2.5" y="5" width="19" height="12" rx="2" />
      <path d="m8 2 4 3 4-3M8 21h8M12 17v4" />
    </>
  ),
};

/** A small light: pulses while things are fine, steady red when they are not. */
function Led({ down }: { down: boolean }) {
  return (
    <span className="relative flex size-2.5 shrink-0">
      {!down && (
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400/50" />
      )}
      <span
        className={`relative inline-flex size-2.5 rounded-full ${
          down
            ? 'bg-red-400 shadow-[0_0_10px_2px_rgba(248,113,113,.55)]'
            : 'bg-emerald-400 shadow-[0_0_10px_2px_rgba(52,211,153,.45)]'
        }`}
      />
    </span>
  );
}

/** Public: how each way of watching is doing right now. */
export function StatusPage() {
  const { t, lang } = useI18n();
  const { data } = usePlatformStatuses();
  const locale = lang === 'pt' ? 'pt-PT' : 'en-GB';
  const downCount = PLATFORMS.filter((id) => stateOf(data, id) === 'down').length;
  const summary: MessageKey =
    downCount === 0
      ? 'status.all.up'
      : downCount === PLATFORMS.length
        ? 'status.all.down'
        : 'status.some.down';
  const when = (iso: string | undefined) =>
    iso && Date.parse(iso)
      ? new Date(iso).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' })
      : '';

  return (
    <>
      <PageHeader title={'status.title' as MessageKey} sub={'status.sub' as MessageKey} />
      <section className="mx-auto flex max-w-4xl flex-col gap-5 px-4 pb-24 sm:px-8">
        <Card highlight={downCount === 0} className="flex-row items-center gap-4">
          <Led down={downCount > 0} />
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-bold sm:text-xl">{t(summary)}</h2>
            {downCount > 0 && (
              <p className="text-muted mt-1 text-sm leading-relaxed">{t('down.body')}</p>
            )}
          </div>
          <span className="text-muted text-sm font-semibold tabular-nums">
            {PLATFORMS.length - downCount}/{PLATFORMS.length}
          </span>
        </Card>

        <ul className="grid gap-5 sm:grid-cols-2">
          {PLATFORMS.map((id) => {
            const row = data?.find((s) => s.id === id);
            const down = stateOf(data, id) === 'down';
            return (
              <li key={id} className="flex">
                <Card className="w-full">
                  <div className="flex items-start gap-4">
                    <IconBadge>
                      <svg
                        viewBox="0 0 24 24"
                        className="text-accent size-6"
                        aria-hidden
                        {...stroke}
                      >
                        {ICON[id]}
                      </svg>
                    </IconBadge>
                    <div className="min-w-0 flex-1">
                      <h3 className="text-lg font-bold">
                        {t(`status.platform.${id}` as MessageKey)}
                      </h3>
                      <p className="text-muted text-sm">
                        {t(`status.platform.${id}.about` as MessageKey)}
                      </p>
                    </div>
                  </div>
                  <div className="border-border/70 flex items-center justify-between gap-3 border-t pt-4">
                    <span
                      className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold ${
                        down ? 'bg-red-500/15 text-red-300' : 'bg-emerald-500/15 text-emerald-300'
                      }`}
                    >
                      <Led down={down} />
                      {t(down ? 'status.down' : 'status.operational')}
                    </span>
                    {row && when(row.updated_at) && (
                      <span className="text-muted text-xs">{when(row.updated_at)}</span>
                    )}
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>

        <p className="text-muted text-center text-xs">{t('status.refresh')}</p>
      </section>
    </>
  );
}
