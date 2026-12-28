import { JoinButton } from '@/features/access/JoinButton';
import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AppleIcon, PhoneIcon, TvIcon, WindowsIcon } from '@/components/PlatformIcons';
import { useI18n } from '@/i18n/i18n';
import { detectOs, detectPhone, DOWNLOAD_URLS, MAC_INSTALL_COMMAND } from '@/lib/desktop';
import { loginPath } from '@/features/auth/redirect';
import { Callout, Card, Steps } from './cards';
import { DownloadLink } from './DownloadLink';
import { LatestVersion } from './LatestVersion';
import { useDownloadAccess } from './useDownloadAccess';
import { PhoneDownloads } from './PhoneDownloads';
import { lk, primaryBtn, secondaryBtn, wrap } from './shared';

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

const DEVICES = [
  { id: 'mac', icon: AppleIcon, name: 'dl.mac.title' },
  { id: 'win', icon: WindowsIcon, name: 'dl.win.title' },
  { id: 'ios', icon: PhoneIcon, name: 'dl.phone.ios.title' },
  { id: 'android', icon: PhoneIcon, name: 'dl.phone.android.title' },
  { id: 'tv', icon: TvIcon, name: 'dl.tv.title' },
] as const;
type Device = (typeof DEVICES)[number]['id'];

/** A numbered heading: the page is read from the top, one step after the other. */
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

export function DownloadPage() {
  const { t } = useI18n();
  const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent;
  const access = useDownloadAccess();
  const fromFilms = Boolean((useLocation().state as { fromFilms?: boolean } | null)?.fromFilms);
  const phone = detectPhone(ua, typeof navigator === 'undefined' ? 0 : navigator.maxTouchPoints);
  const mine: Device = phone ?? (detectOs(ua) === 'windows' ? 'win' : 'mac');
  const [device, setDevice] = useState<Device>(mine);
  const site = window.location.host;
  const tvSteps = (['1', '2', '3', '4'] as const).map((n) =>
    t(lk(`dl.tv.${n}`), { address: `${site}/tv-app`, tv: `${site}/tv` }),
  );
  const desktopSteps = (kind: 'mac' | 'win') =>
    (kind === 'mac' ? (['1', '2', '3', '4'] as const) : (['1', '2', '3'] as const)).map((n) =>
      t(lk(`dl.install.${kind}.${n}`)),
    );

  return (
    <div className={`${wrap} flex max-w-4xl! flex-col gap-12 pt-12 pb-20`}>
      <header className="flex flex-col items-center gap-4 text-center">
        <h1 className="text-4xl font-extrabold tracking-tight text-balance sm:text-5xl">
          {t(lk('dl.page.title'))}
        </h1>
        <p className="text-muted max-w-xl text-lg leading-relaxed">{t(lk('dl.page.sub'))}</p>
        {!phone && <LatestVersion />}
        {access === 'member' && (
          <Link to="/home" className={secondaryBtn}>
            {t(lk('dl.web.use'))}
          </Link>
        )}
      </header>

      {fromFilms && !phone && (
        <Callout tone="warn" title={t('landing.dl.pcOnly.title')}>
          {t('landing.dl.pcOnly.text')}
        </Callout>
      )}

      {access !== 'member' && access !== 'loading' && (
        <div
          id="access"
          role="status"
          className="border-accent/40 bg-accent/10 flex flex-col gap-4 rounded-2xl border p-5 sm:flex-row sm:items-center"
        >
          <p className="flex-1 text-sm leading-relaxed">{t(`download.locked.${access}`)}</p>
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

      <section className="flex flex-col gap-5">
        <Step n={1} title={t(lk('dl.step1'))} />
        <div role="tablist" className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {DEVICES.map(({ id, icon: Icon, name }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={device === id}
              onClick={() => setDevice(id)}
              className={`flex min-h-28 flex-col items-center justify-center gap-2 rounded-2xl border p-3 text-center transition-colors last:max-sm:col-span-2 ${
                device === id
                  ? 'border-accent bg-accent/12'
                  : 'border-border bg-surface/60 hover:border-accent/50'
              }`}
            >
              <Icon className="size-6" />
              <span className="text-sm font-bold">{t(lk(name))}</span>
              {mine === id && (
                <span className="text-accent text-[11px] font-semibold">{t(lk('dl.yours'))}</span>
              )}
            </button>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-5">
        <Step n={2} title={t(lk('dl.step2'))} sub={t(lk(`dl.need.${device}`))} />
        <Card>
          {(device === 'mac' || device === 'win') && (
            <>
              <div className="flex flex-wrap gap-3">
                {device === 'mac' ? (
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
              {device === 'mac' && (
                <p className="text-muted text-sm leading-relaxed">{t(lk('dl.mac.which'))}</p>
              )}
              <Steps items={desktopSteps(device)} />
              <Callout tone="warn" title={t(lk('dl.first.title'))}>
                {t(lk('app.help'))}
              </Callout>
            </>
          )}
          {device === 'mac' && (
            <details className="border-border group rounded-2xl border">
              <summary className="flex min-h-12 cursor-pointer items-center justify-between gap-3 px-4 text-sm font-bold">
                {t(lk('dl.mac.terminal.title'))}
                <span aria-hidden className="text-muted transition-transform group-open:rotate-180">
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
          {(device === 'ios' || device === 'android') && <PhoneDownloads os={device} />}
          {device === 'tv' && <Steps items={tvSteps} />}
        </Card>
      </section>

      <section className="flex flex-col gap-5">
        <Step n={3} title={t(lk('dl.step3'))} />
        <div className="grid gap-3 sm:grid-cols-3">
          {(['1', '2', '3'] as const).map((n) => (
            <div key={n} className="border-border bg-surface/60 rounded-2xl border p-5">
              <p className="font-bold">{t(lk(`dl.after.${n}.title`))}</p>
              <p className="text-muted mt-1 text-sm leading-relaxed">
                {t(lk(`dl.after.${n}.text`))}
              </p>
            </div>
          ))}
        </div>
      </section>

      <Callout tone="info" title={t('beta.download.title')}>
        {t('beta.download.text')}
      </Callout>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <Link to="/faq" className={secondaryBtn}>
          {t(lk('nav.faq'))}
        </Link>
        <Link to="/support" className={secondaryBtn}>
          {t(lk('nav.support'))}
        </Link>
      </div>
      <p className="text-muted text-center text-sm">{t(lk('dl.other'))}</p>
    </div>
  );
}
