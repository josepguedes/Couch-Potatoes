import type { ReactNode } from 'react';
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

const mono = 'font-mono tracking-wider uppercase';

/** Public: how each way of watching is doing right now. */
export function StatusPage() {
  const { t, lang } = useI18n();
  const { data } = usePlatformStatuses();
  const locale = lang === 'pt' ? 'pt-PT' : 'en-GB';
  const downCount = PLATFORMS.filter((id) => stateOf(data, id) === 'down').length;
  const allDown = downCount === PLATFORMS.length;
  const summary: MessageKey =
    downCount === 0 ? 'status.all.up' : allDown ? 'status.all.down' : 'status.some.down';
  const when = (iso: string | undefined) =>
    iso && Date.parse(iso)
      ? new Date(iso).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' })
      : '';

  return (
    <>
      <PageHeader title={'status.title' as MessageKey} sub={'status.sub' as MessageKey} />
      <section className="mx-auto flex max-w-3xl flex-col gap-5 px-4 pb-24 sm:px-8">
        {/* The verdict, as a line on a console. */}
        <div
          className={`relative overflow-hidden rounded-2xl border bg-black/40 p-5 backdrop-blur sm:p-6 ${
            downCount === 0 ? 'border-emerald-400/25' : 'border-red-400/25'
          }`}
        >
          <div
            aria-hidden
            className={`absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent to-transparent ${
              downCount === 0 ? 'via-emerald-400/70' : 'via-red-400/70'
            }`}
          />
          <div className="flex items-center gap-3">
            <Led down={downCount > 0} />
            <span
              className={`text-sm font-semibold ${mono} ${downCount ? 'text-red-300' : 'text-emerald-300'}`}
            >
              {t(summary)}
            </span>
            <span className={`text-muted ml-auto text-xs ${mono}`}>
              {PLATFORMS.length - downCount}/{PLATFORMS.length}
            </span>
          </div>
          {downCount > 0 && (
            <p className="text-muted mt-3 pl-[1.375rem] text-sm leading-relaxed">
              {t('down.body')}
            </p>
          )}
        </div>

        <ul className="divide-border/70 border-border/70 divide-y overflow-hidden rounded-2xl border bg-black/30 backdrop-blur">
          {PLATFORMS.map((id) => {
            const row = data?.find((s) => s.id === id);
            const down = stateOf(data, id) === 'down';
            return (
              <li
                key={id}
                className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-4 transition-colors hover:bg-white/[.03] sm:flex-nowrap sm:px-6 sm:py-5"
              >
                <span
                  className={`grid size-11 shrink-0 place-items-center rounded-xl border ${
                    down
                      ? 'border-red-400/25 bg-red-500/10 text-red-300'
                      : 'border-emerald-400/25 bg-emerald-500/10 text-emerald-300'
                  }`}
                >
                  <svg viewBox="0 0 24 24" className="size-5.5" aria-hidden {...stroke}>
                    {ICON[id]}
                  </svg>
                </span>
                <div className="min-w-0 flex-1 basis-40">
                  <div className="font-semibold">{t(`status.platform.${id}` as MessageKey)}</div>
                  <div className={`text-muted text-[11px] ${mono}`}>
                    {t(`status.platform.${id}.about` as MessageKey)}
                  </div>
                </div>
                <div className="flex flex-col items-start gap-1 max-sm:ml-15 sm:items-end">
                  <span
                    className={`inline-flex items-center gap-2 rounded-md border px-2.5 py-1 text-[11px] font-semibold ${mono} ${
                      down
                        ? 'border-red-400/30 bg-red-500/10 text-red-300'
                        : 'border-emerald-400/30 bg-emerald-500/10 text-emerald-300'
                    }`}
                  >
                    <Led down={down} />
                    {t(down ? 'status.down' : 'status.operational')}
                  </span>
                  {row && when(row.updated_at) && (
                    <span className={`text-muted text-[10px] ${mono}`}>{when(row.updated_at)}</span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>

        <p className={`text-muted text-center text-[11px] ${mono}`}>{t('status.refresh')}</p>
      </section>
    </>
  );
}
