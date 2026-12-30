import type { ReactNode } from 'react';
import { AppleIcon, PhoneIcon, TvIcon, WindowsIcon } from '@/components/PlatformIcons';
import { wrap } from '@/features/landing/shared';
import { useI18n } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/en';
import type { Platform } from '@/lib/database.types';
import { effectiveStateOf, usePlatformStatuses } from './hooks';
import { overallOf, PLATFORMS } from './platforms';

const TONE = {
  ok: {
    text: 'text-emerald-300',
    pill: 'bg-emerald-500/15 text-emerald-300',
    dot: 'bg-emerald-400',
  },
  warn: { text: 'text-amber-300', pill: 'bg-amber-500/15 text-amber-300', dot: 'bg-amber-400' },
  bad: { text: 'text-red-300', pill: 'bg-red-500/15 text-red-300', dot: 'bg-red-400' },
} as const;
type Tone = keyof typeof TONE;

/** A small light: pulses while things are fine, steady when they are not. */
function Led({ tone }: { tone: Tone }) {
  return (
    <span className="relative flex size-2.5 shrink-0">
      {tone === 'ok' && (
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400/50" />
      )}
      <span className={`relative inline-flex size-2.5 rounded-full ${TONE[tone].dot}`} />
    </span>
  );
}

function Pill({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold ${TONE[tone].pill}`}
    >
      <Led tone={tone} />
      {children}
    </span>
  );
}

const GLOBE = (
  <svg
    viewBox="0 0 24 24"
    className="size-6"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.6"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    <circle cx="12" cy="12" r="9" />
    <path d="M3 12h18M12 3c2.6 2.7 3.9 5.7 3.9 9s-1.3 6.3-3.9 9c-2.6-2.7-3.9-5.7-3.9-9S9.4 5.7 12 3Z" />
  </svg>
);

const ICON: Record<Platform, ReactNode> = {
  web: GLOBE,
  desktop: (
    <span className="flex gap-1">
      <AppleIcon />
      <WindowsIcon />
    </span>
  ),
  mobile: <PhoneIcon className="size-6" />,
  tv: <TvIcon className="size-6" />,
};

/** Public: is each way of watching working right now. */
export function StatusPage() {
  const { t } = useI18n();
  const platforms = usePlatformStatuses();
  const platformsDown = PLATFORMS.filter(
    (id) => effectiveStateOf(platforms.data, id) === 'down',
  ).length;
  const overall = overallOf(platformsDown, PLATFORMS.length);
  const headline = {
    ok: { tone: 'ok', key: 'status.all.up' },
    partial: { tone: 'warn', key: 'status.some.down' },
    major: { tone: 'bad', key: 'status.all.down' },
  } as const;
  const { tone, key } = headline[overall];

  return (
    <div className={`${wrap} flex max-w-4xl! flex-col gap-10 pt-12 pb-20`}>
      <header className="flex flex-col items-center gap-5 text-center">
        <h1 className="text-4xl font-extrabold tracking-tight text-balance sm:text-5xl">
          {t('status.title')}
        </h1>
        <p className="text-muted max-w-xl text-lg leading-relaxed">{t('status.sub')}</p>
        <div
          role="status"
          className={`flex w-full max-w-xl items-center justify-center gap-3 rounded-2xl border px-5 py-4 ${
            tone === 'ok'
              ? 'border-emerald-400/30 bg-emerald-500/10'
              : tone === 'warn'
                ? 'border-amber-400/30 bg-amber-500/10'
                : 'border-red-400/30 bg-red-500/10'
          }`}
        >
          <Led tone={tone} />
          <span className={`text-lg font-bold ${TONE[tone].text}`}>{t(key)}</span>
        </div>
      </header>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {PLATFORMS.map((id) => {
          const down = effectiveStateOf(platforms.data, id) === 'down';
          return (
            <div
              key={id}
              className="border-border bg-surface/60 flex min-h-40 flex-col items-center justify-center gap-4 rounded-2xl border p-4 text-center"
            >
              <span className={down ? 'text-red-300' : 'text-accent'}>{ICON[id]}</span>
              <span className="font-bold">{t(`status.platform.${id}` as MessageKey)}</span>
              <Pill tone={down ? 'bad' : 'ok'}>
                {t(down ? 'status.down' : 'status.operational')}
              </Pill>
            </div>
          );
        })}
      </section>
    </div>
  );
}
