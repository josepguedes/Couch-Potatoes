import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AppleIcon, WindowsIcon } from '@/components/PlatformIcons';
import { useI18n } from '@/i18n/i18n';
import { detectOs, DOWNLOAD_URLS, MAC_INSTALL_COMMAND } from '@/lib/desktop';
import { PosterWall } from '@/features/auth/PosterWall';
import { loginPath } from '@/features/auth/redirect';
import { Callout, Card, Chip, IconBadge, Steps } from './cards';
import { DownloadLink } from './DownloadLink';
import { useDownloadAccess } from './useDownloadAccess';
import { lk, primaryBtn, secondaryBtn, sectionTitle, wrap } from './shared';
import { HeroMockup } from './home/HeroMockup';

function CommandBox({ command }: { command: string }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const copy = () => {
    void navigator.clipboard?.writeText(command).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  };
  return (
    <div className="border-border bg-bg rounded-2xl border p-3">
      <code className="text-muted block max-h-20 overflow-hidden text-xs leading-relaxed break-all">
        {command}
      </code>
      <button type="button" onClick={copy} className={`${secondaryBtn} mt-3 w-full`}>
        {copied ? `✓ ${t(lk('tv.copied'))}` : t(lk('dl.mac.terminal.copy'))}
      </button>
    </div>
  );
}

const WHY = [
  { n: '1', icon: '💬' },
  { n: '2', icon: '🎯' },
  { n: '3', icon: '🎞️' },
] as const;

type Tab = 'mac' | 'win';

export function DownloadPage() {
  const { t } = useI18n();
  const os = detectOs(typeof navigator === 'undefined' ? '' : navigator.userAgent);
  const access = useDownloadAccess();
  const [tab, setTab] = useState<Tab>(os === 'windows' ? 'win' : 'mac');
  const steps = (kind: Tab) =>
    (kind === 'mac' ? (['1', '2', '3', '4'] as const) : (['1', '2', '3'] as const)).map((n) =>
      t(lk(`dl.install.${kind}.${n}`)),
    );

  const macBtn = (
    <DownloadLink
      href={DOWNLOAD_URLS.macArm}
      className={os === 'windows' ? secondaryBtn : primaryBtn}
    >
      <AppleIcon /> {t(lk('dl.mac.arm'))}
    </DownloadLink>
  );
  const winBtn = (
    <DownloadLink
      href={DOWNLOAD_URLS.windows}
      className={os === 'windows' ? primaryBtn : secondaryBtn}
    >
      <WindowsIcon /> {t(lk('dl.win.btn'))}
    </DownloadLink>
  );

  return (
    <>
      {/* Top: what it is, the button for your computer, and a peek at the app. */}
      <section className="relative isolate overflow-hidden">
        <PosterWall />
        <div
          className={`${wrap} relative grid grid-cols-[minmax(0,1fr)] items-center gap-12 pt-12 pb-16 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:pt-20`}
        >
          <div className="flex flex-col items-start gap-6">
            <Chip>Beta</Chip>
            <h1 className="text-4xl leading-[1.05] font-extrabold tracking-tight sm:text-6xl">
              {t(lk('dl.title'))}
            </h1>
            <p className="text-muted max-w-lg text-lg leading-relaxed">{t(lk('dl.sub'))}</p>
            <div className="flex flex-wrap gap-3">
              {os === 'windows' ? [winBtn, macBtn] : [macBtn, winBtn]}
            </div>
            <DownloadLink
              href={DOWNLOAD_URLS.macIntel}
              className="text-muted hover:text-text -mt-2 max-w-sm text-sm underline underline-offset-4"
            >
              {t(lk('dl.mac.intel'))}
            </DownloadLink>
            {(access === 'guest' || access === 'pending') && (
              <div
                id="access"
                role="status"
                className="border-accent/40 bg-accent/10 flex max-w-lg flex-col gap-3 rounded-2xl border p-4"
              >
                <p className="text-sm leading-relaxed">
                  {t(access === 'guest' ? 'download.locked.guest' : 'download.locked.pending')}
                </p>
                {access === 'guest' && (
                  <div className="flex flex-wrap gap-2">
                    <Link to={loginPath('/download')} className={primaryBtn}>
                      {t(lk('nav.signin'))}
                    </Link>
                    <Link to="/signup" className={secondaryBtn}>
                      {t(lk('hero.join'))}
                    </Link>
                  </div>
                )}
              </div>
            )}
          </div>
          <HeroMockup />
        </div>
      </section>

      {/* How to install: one card, switch between Mac and Windows. */}
      <section className="bg-surface/40 border-border/60 border-y">
        <div className={`${wrap} py-14`}>
          <div className="mx-auto flex max-w-3xl min-w-0 flex-col gap-6">
            <div
              role="tablist"
              aria-label={t(lk('dl.install.title'))}
              className="bg-surface border-border mx-auto flex gap-1 rounded-2xl border p-1"
            >
              {(
                [
                  ['mac', AppleIcon, 'dl.mac.title'],
                  ['win', WindowsIcon, 'dl.win.title'],
                ] as const
              ).map(([id, Icon, label]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={tab === id}
                  onClick={() => setTab(id)}
                  className={`flex min-h-11 items-center gap-2.5 rounded-xl px-6 text-sm font-bold transition-colors ${
                    tab === id ? 'bg-accent text-bg' : 'text-muted hover:text-text'
                  }`}
                >
                  <Icon className="size-4" /> {t(lk(label))}
                </button>
              ))}
            </div>

            <Card>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-xs font-bold tracking-[0.2em] uppercase">
                  {t(lk('dl.install.title'))}
                </h2>
                <Chip>{t(lk(tab === 'mac' ? 'dl.mac.text' : 'dl.win.text'))}</Chip>
              </div>
              <Steps items={steps(tab)} />

              {tab === 'mac' && (
                <details className="border-border group mt-2 rounded-2xl border">
                  <summary className="flex min-h-12 cursor-pointer items-center justify-between gap-3 px-4 text-sm font-bold">
                    {t(lk('dl.mac.terminal.title'))}
                    <span
                      aria-hidden
                      className="text-muted transition-transform group-open:rotate-180"
                    >
                      ▾
                    </span>
                  </summary>
                  <div className="flex flex-col gap-3 px-4 pb-4">
                    <p className="text-muted text-sm leading-relaxed">
                      {t(lk('dl.mac.terminal.text'))}
                    </p>
                    {access === 'member' ? (
                      <CommandBox command={MAC_INSTALL_COMMAND} />
                    ) : (
                      <p className="text-muted text-sm">{t('download.locked.command')}</p>
                    )}
                  </div>
                </details>
              )}

              <div className="flex flex-wrap gap-3 pt-1">
                {tab === 'mac' ? (
                  <>
                    <DownloadLink href={DOWNLOAD_URLS.macArm} className={primaryBtn}>
                      <AppleIcon /> {t(lk('dl.mac.arm'))}
                    </DownloadLink>
                    <DownloadLink href={DOWNLOAD_URLS.macIntel} className={secondaryBtn}>
                      <AppleIcon /> {t(lk('dl.mac.intel'))}
                    </DownloadLink>
                  </>
                ) : (
                  <DownloadLink href={DOWNLOAD_URLS.windows} className={primaryBtn}>
                    <WindowsIcon /> {t(lk('dl.win.btn'))}
                  </DownloadLink>
                )}
              </div>
            </Card>

            <div className="grid gap-4 md:grid-cols-2">
              <Callout tone="info" title={t('beta.download.title')}>
                {t('beta.download.text')}
              </Callout>
              <Callout tone="warn" title={t(lk('dl.first.title'))}>
                {t(lk('app.help'))}
              </Callout>
            </div>
            <p className="text-muted text-center text-sm">{t(lk('dl.other'))}</p>
          </div>
        </div>
      </section>

      <section className={`${wrap} py-16`}>
        <h2 className={`${sectionTitle} mb-8 text-center`}>{t(lk('dl.why.title'))}</h2>
        <div className="grid gap-4 md:grid-cols-3">
          {WHY.map((w) => (
            <Card key={w.n} className="items-start">
              <IconBadge>{w.icon}</IconBadge>
              <p className="font-semibold">{t(lk(`dl.why.${w.n}`))}</p>
            </Card>
          ))}
        </div>
        <div className="mt-8 flex justify-center">
          <Link to="/faq" className={secondaryBtn}>
            {t(lk('nav.faq'))}
          </Link>
        </div>
      </section>
    </>
  );
}
