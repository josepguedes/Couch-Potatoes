import { Link } from 'react-router-dom';
import { AppleIcon, WindowsIcon } from '@/components/PlatformIcons';
import { useI18n } from '@/i18n/i18n';
import { detectOs, DOWNLOAD_URLS } from '@/lib/desktop';
import { Callout, Card, Chip, IconBadge, Steps } from './cards';
import { lk, primaryBtn, secondaryBtn, sectionTitle, wrap } from './shared';
import { PageHeader } from './ui';

const WHY = [
  { n: '1', icon: '💬' },
  { n: '2', icon: '🎯' },
  { n: '3', icon: '🎞️' },
] as const;

export function DownloadPage() {
  const { t } = useI18n();
  const os = detectOs(typeof navigator === 'undefined' ? '' : navigator.userAgent);
  const steps = (kind: 'mac' | 'win') =>
    (kind === 'mac' ? (['1', '2', '3', '4'] as const) : (['1', '2', '3'] as const)).map((n) =>
      t(lk(`dl.install.${kind}.${n}`)),
    );

  return (
    <>
      <PageHeader title={lk('dl.title')} sub={lk('dl.sub')} />

      <section className={`${wrap} pb-14`}>
        <div className="grid gap-4 md:grid-cols-2">
          <Card highlight={os === 'mac'}>
            <div className="flex items-center gap-4">
              <IconBadge className="size-14">
                <AppleIcon className="size-7" />
              </IconBadge>
              <div>
                <h2 className="text-2xl font-bold">{t(lk('dl.mac.title'))}</h2>
                <Chip>{t(lk('dl.mac.text'))}</Chip>
              </div>
            </div>
            <div className="flex flex-col gap-3">
              <a href={DOWNLOAD_URLS.macArm} className={os === 'mac' ? primaryBtn : secondaryBtn}>
                <AppleIcon /> {t(lk('dl.mac.arm'))}
              </a>
              <a href={DOWNLOAD_URLS.macIntel} className={secondaryBtn}>
                <AppleIcon /> {t(lk('dl.mac.intel'))}
              </a>
            </div>
            <div className="border-border mt-1 border-t pt-5">
              <h3 className="text-muted mb-4 text-xs font-bold tracking-[0.2em] uppercase">
                {t(lk('dl.install.title'))}
              </h3>
              <Steps items={steps('mac')} />
            </div>
          </Card>

          <Card highlight={os === 'windows'}>
            <div className="flex items-center gap-4">
              <IconBadge className="size-14">
                <WindowsIcon className="size-6" />
              </IconBadge>
              <div>
                <h2 className="text-2xl font-bold">{t(lk('dl.win.title'))}</h2>
                <Chip>{t(lk('dl.win.text'))}</Chip>
              </div>
            </div>
            <div className="flex flex-col gap-3">
              <a
                href={DOWNLOAD_URLS.windows}
                className={os === 'windows' ? primaryBtn : secondaryBtn}
              >
                <WindowsIcon /> {t(lk('dl.win.btn'))}
              </a>
            </div>
            <div className="border-border mt-1 border-t pt-5">
              <h3 className="text-muted mb-4 text-xs font-bold tracking-[0.2em] uppercase">
                {t(lk('dl.install.title'))}
              </h3>
              <Steps items={steps('win')} />
            </div>
          </Card>
        </div>

        <div className="mx-auto mt-6 flex max-w-3xl flex-col gap-4">
          <Callout tone="info" title={t('beta.download.title')}>
            {t('beta.download.text')}
          </Callout>
          <Callout tone="warn" title={t(lk('dl.first.title'))}>
            {t(lk('app.help'))}
          </Callout>
        </div>
        <p className="text-muted mt-6 text-center text-sm">{t(lk('dl.other'))}</p>
      </section>

      <section className="bg-surface/40 border-border/60 border-y">
        <div className={`${wrap} py-16`}>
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
        </div>
      </section>
    </>
  );
}
