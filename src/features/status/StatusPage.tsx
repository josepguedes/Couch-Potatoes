import { useEffect, useState, type ReactNode } from 'react';
import { AppleIcon, PhoneIcon, TvIcon, WindowsIcon } from '@/components/PlatformIcons';
import { Card } from '@/features/landing/cards';
import { wrap } from '@/features/landing/shared';
import { useI18n } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/en';
import type { Platform } from '@/lib/database.types';
import { stateOf, usePlatformStatuses } from './hooks';
import { PLATFORMS } from './platforms';
import {
  barsOf,
  overallOf,
  pingSite,
  SERVICE_ABOUT,
  SERVICE_LABEL,
  uptimeOf,
  useServiceReport,
  type Bar,
  type ServiceCheck,
  type ServiceState,
} from './services';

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

const toneOfState = (s: ServiceState): Tone =>
  s === 'operational' ? 'ok' : s === 'slow' ? 'warn' : 'bad';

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

/** A numbered heading, as on the download page. */
function Step({ n, title, sub }: { n: number; title: string; sub?: string }) {
  return (
    <header className="flex items-start gap-4">
      <span className="bg-accent text-bg grid size-9 shrink-0 place-items-center rounded-full text-base font-black">
        {n}
      </span>
      <div>
        <h2 className="text-2xl font-bold tracking-tight">{title}</h2>
        {sub && <p className="text-muted mt-1 text-sm">{sub}</p>}
      </div>
    </header>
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

const BAR = {
  up: 'bg-emerald-400',
  wobble: 'bg-amber-400',
  down: 'bg-red-400',
  none: 'bg-white/10',
} as const;

/** Ninety days, one bar each: green all day, amber with a few failures, red with many, grey unknown. */
function Bars({ bars, locale }: { bars: Bar[]; locale: string }) {
  return (
    <div className="flex h-9 gap-[2px]" role="img" aria-hidden>
      {bars.map((b) => (
        <span
          key={b.day}
          title={`${new Date(`${b.day}T12:00:00`).toLocaleDateString(locale, { dateStyle: 'medium' })}${
            b.checks ? ` · ${b.checks - b.failures}/${b.checks}` : ''
          }`}
          className={`flex-1 rounded-[2px] ${BAR[b.level]}`}
        />
      ))}
    </div>
  );
}

function ServiceRow({
  check,
  history,
  locale,
}: {
  check: ServiceCheck;
  history: ReturnType<typeof useServiceReport>['data'];
  locale: string;
}) {
  const { t } = useI18n();
  const bars = barsOf(history?.history ?? [], check.id);
  const uptime = uptimeOf(bars);
  const tone = toneOfState(check.state);
  return (
    <li className="flex flex-col gap-3 px-5 py-5 sm:px-6">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1 basis-48">
          <h3 className="font-bold">{t(SERVICE_LABEL[check.id])}</h3>
          <p className="text-muted text-sm">{t(SERVICE_ABOUT[check.id])}</p>
        </div>
        <span className="text-muted text-sm font-semibold tabular-nums">
          {check.state === 'down' ? '—' : `${check.ms} ms`}
        </span>
        <Pill tone={tone}>
          {t(
            check.state === 'operational'
              ? 'status.operational'
              : check.state === 'slow'
                ? 'status.slow'
                : 'status.down',
          )}
        </Pill>
      </div>
      <Bars bars={bars} locale={locale} />
      <div className="text-muted flex items-center gap-3 text-xs">
        <span>{t('status.ago90')}</span>
        <span className="bg-border/70 h-px flex-1" />
        <span className="font-semibold tabular-nums">
          {uptime === null ? t('status.collecting') : t('status.uptime', { pct: uptime })}
        </span>
        <span className="bg-border/70 h-px flex-1" />
        <span>{t('status.today')}</span>
      </div>
    </li>
  );
}

/** Public: how each way of watching, and each service behind it, is doing right now. */
export function StatusPage() {
  const { t, lang } = useI18n();
  const locale = lang === 'pt' ? 'pt-PT' : 'en-GB';
  const platforms = usePlatformStatuses();
  const report = useServiceReport();
  const [ping, setPing] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    void pingSite().then((ms) => live && setPing(ms));
    return () => {
      live = false;
    };
  }, []);

  const services = report.data?.services ?? [];
  const platformsDown = PLATFORMS.filter((id) => stateOf(platforms.data, id) === 'down').length;
  const overall = overallOf(services, platformsDown, PLATFORMS.length);
  const headline = {
    ok: { tone: 'ok', key: 'status.all.up' },
    partial: { tone: 'warn', key: 'status.some.down' },
    major: { tone: 'bad', key: 'status.all.down' },
  } as const;
  const { tone, key } = headline[overall];
  const checked = report.data
    ? new Date(report.data.checkedAt).toLocaleTimeString(locale, { timeStyle: 'medium' })
    : null;

  return (
    <div className={`${wrap} flex max-w-4xl! flex-col gap-12 pt-12 pb-20`}>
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
        <p className="text-muted flex flex-wrap justify-center gap-x-5 gap-y-1 text-xs tabular-nums">
          {checked && <span>{t('status.checked', { time: checked })}</span>}
          {ping !== null && <span>{t('status.ping', { ms: ping })}</span>}
        </p>
      </header>

      <section className="flex flex-col gap-5">
        <Step n={1} title={t('status.step.apps')} sub={t('status.step.apps.sub')} />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {PLATFORMS.map((id) => {
            const down = stateOf(platforms.data, id) === 'down';
            return (
              <div
                key={id}
                className="border-border bg-surface/60 flex min-h-36 flex-col items-center justify-center gap-3 rounded-2xl border p-3 text-center"
              >
                <span className={down ? 'text-red-300' : 'text-accent'}>{ICON[id]}</span>
                <span className="text-sm font-bold">
                  {t(`status.platform.${id}` as MessageKey)}
                </span>
                <Pill tone={down ? 'bad' : 'ok'}>
                  {t(down ? 'status.down' : 'status.operational')}
                </Pill>
              </div>
            );
          })}
        </div>
      </section>

      <section className="flex flex-col gap-5">
        <Step n={2} title={t('status.step.services')} sub={t('status.step.services.sub')} />
        <Card className="gap-0 p-0 sm:p-0">
          {report.isPending ? (
            <p className="text-muted p-6 text-sm">{t('status.checking')}</p>
          ) : report.isError ? (
            <p className="p-6 text-sm text-amber-300">{t('status.unreachable')}</p>
          ) : (
            <ul className="divide-border/70 divide-y">
              {services.map((s) => (
                <ServiceRow key={s.id} check={s} history={report.data} locale={locale} />
              ))}
            </ul>
          )}
        </Card>
        <p className="text-muted text-center text-xs">{t('status.refresh')}</p>
      </section>
    </div>
  );
}
