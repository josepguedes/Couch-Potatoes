import { JoinButton } from '@/features/access/JoinButton';
import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AppleIcon, PhoneIcon, TvIcon, WindowsIcon } from '@/components/PlatformIcons';
import { useI18n } from '@/i18n/i18n';
import { detectOs, detectPhone, DOWNLOAD_URLS, MAC_INSTALL_COMMAND } from '@/lib/desktop';
import { loginPath } from '@/features/auth/redirect';
import { Callout, Card, Chip, IconBadge, Steps } from './cards';
import { DownloadLink } from './DownloadLink';
import { LatestVersion } from './LatestVersion';
import { useDownloadAccess } from './useDownloadAccess';
import { PhoneDownloads } from './PhoneDownloads';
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

type Tab = 'mac' | 'win' | 'phone' | 'tv';

export function DownloadPage() {
  const { t } = useI18n();
  const os = detectOs(typeof navigator === 'undefined' ? '' : navigator.userAgent);
  const access = useDownloadAccess();
  const fromFilms = Boolean((useLocation().state as { fromFilms?: boolean } | null)?.fromFilms);
  const phone = detectPhone(
    typeof navigator === 'undefined' ? '' : navigator.userAgent,
    typeof navigator === 'undefined' ? 0 : navigator.maxTouchPoints,
  );
  /** Approved: the web version is offered first, the installers only when asked for. */
  const [wantsApp, setWantsApp] = useState(false);
  const webFirst = access === 'member' && !wantsApp;
  const [tab, setTab] = useState<Tab>(phone ? 'phone' : os === 'windows' ? 'win' : 'mac');
  const steps = (kind: 'mac' | 'win') =>
    (kind === 'mac' ? (['1', '2', '3', '4'] as const) : (['1', '2', '3'] as const)).map((n) =>
      t(lk(`dl.install.${kind}.${n}`)),
    );
  const site = window.location.host;
  const tvSteps = (['1', '2', '3', '4'] as const).map((n) =>
    t(lk(`dl.tv.${n}`), { address: `${site}/tv-app`, tv: `${site}/tv` }),
  );
  const installHere = () =>
    document.getElementById('install')?.scrollIntoView({ behavior: 'smooth', block: 'start' });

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
        <div
          className={`${wrap} relative grid grid-cols-[minmax(0,1fr)] items-center gap-12 pt-12 pb-16 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:pt-20`}
        >
          <div className="flex flex-col items-start gap-6">
            {fromFilms && !phone && (
              <Callout tone="warn" title={t('landing.dl.pcOnly.title')}>
                {t('landing.dl.pcOnly.text')}
              </Callout>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <Chip>Beta</Chip>
              {!phone && <LatestVersion />}
            </div>
            <h1 className="text-4xl leading-[1.05] font-extrabold tracking-tight text-balance sm:text-6xl">
              {t(lk(phone ? 'dl.phone.hero.title' : 'dl.title'))}
            </h1>
            <p className="text-muted max-w-lg text-lg leading-relaxed">
              {t(lk(phone ? 'dl.phone.hero.sub' : 'dl.sub'))}
            </p>
            {webFirst ? (
              <div className="flex flex-col items-start gap-3">
                <Link to="/home" className={primaryBtn}>
                  {t(lk('dl.web.use'))}
                </Link>
                <button
                  type="button"
                  onClick={() => setWantsApp(true)}
                  className="text-muted hover:text-text text-sm underline underline-offset-4"
                >
                  {t(lk('dl.web.app'))}
                </button>
              </div>
            ) : phone ? (
              <button type="button" onClick={installHere} className={primaryBtn}>
                <PhoneIcon /> {t(lk('dl.phone.btn'))}
              </button>
            ) : (
              <>
                <div className="flex flex-wrap gap-3">
                  {os === 'windows' ? [winBtn, macBtn] : [macBtn, winBtn]}
                </div>
                <DownloadLink
                  href={DOWNLOAD_URLS.macIntel}
                  className="text-muted hover:text-text -mt-2 max-w-sm text-sm underline underline-offset-4"
                >
                  {t(lk('dl.mac.intel'))}
                </DownloadLink>
              </>
            )}
            {access !== 'member' && access !== 'loading' && (
              <div
                id="access"
                role="status"
                className="border-accent/40 bg-accent/10 flex max-w-lg flex-col gap-3 rounded-2xl border p-4"
              >
                <p className="text-sm leading-relaxed">{t(`download.locked.${access}`)}</p>
                {access === 'none' && <JoinButton className={primaryBtn} />}
                {access === 'guest' && (
                  <div className="flex flex-wrap gap-2">
                    <Link to={loginPath('/download')} className={primaryBtn}>
                      {t(lk('nav.signin'))}
                    </Link>
                    <JoinButton className={secondaryBtn} />
                  </div>
                )}
              </div>
            )}
          </div>
          <HeroMockup />
        </div>
      </section>

      {/* How to install: one card, switch between Mac and Windows. */}
      <section id="install" className="bg-surface/40 border-border/60 scroll-mt-20 border-y">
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
                  ['phone', PhoneIcon, 'dl.phone.title'],
                  ['tv', TvIcon, 'dl.tv.title'],
                ] as const
              ).map(([id, Icon, label]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={tab === id}
                  onClick={() => setTab(id)}
                  className={`flex min-h-11 items-center gap-2.5 rounded-xl px-4 text-sm font-bold transition-colors sm:px-6 ${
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
                <Chip>
                  {t(
                    lk(
                      tab === 'mac'
                        ? 'dl.mac.text'
                        : tab === 'win'
                          ? 'dl.win.text'
                          : tab === 'tv'
                            ? 'dl.tv.text'
                            : 'dl.phone.text',
                    ),
                  )}
                </Chip>
              </div>
              {tab === 'phone' ? (
                <PhoneDownloads phone={phone} />
              ) : (
                <Steps items={tab === 'tv' ? tvSteps : steps(tab)} />
              )}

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
                {tab === 'phone' || tab === 'tv' ? null : tab === 'mac' ? (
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
