import { useState } from 'react';
import { TvIcon } from '@/components/PlatformIcons';
import { useI18n } from '@/i18n/i18n';
import { Callout, CheckList, Card, IconBadge } from './cards';
import { lk, secondaryBtn, wrap } from './shared';
import { PageHeader } from './ui';

function AddressBar({ address }: { address: string }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const copy = () => {
    void navigator.clipboard?.writeText(address).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  };
  return (
    <div>
      <p className="text-muted mb-2 text-xs font-bold tracking-[0.2em] uppercase">
        {t(lk('tv.address'))}
      </p>
      <div className="border-border bg-bg flex items-center gap-3 rounded-2xl border p-2 pl-5">
        <span aria-hidden className="text-accent">
          🔒
        </span>
        <span className="min-w-0 flex-1 text-lg font-bold break-all sm:text-xl">{address}</span>
        <button type="button" onClick={copy} className={`${secondaryBtn} shrink-0`}>
          {copied ? `✓ ${t(lk('tv.copied'))}` : t(lk('tv.copy'))}
        </button>
      </div>
    </div>
  );
}

export function SmartTvPage() {
  const { t } = useI18n();
  // What to type on the TV: this site's own address, without the scheme.
  const address = typeof window === 'undefined' ? '' : window.location.host;

  return (
    <>
      <PageHeader title={lk('tv.title')} sub={lk('tv.sub')} />

      <section className={`${wrap} pb-14`}>
        <div className="grid gap-4 md:grid-cols-2">
          <Card highlight>
            <div className="flex items-center gap-4">
              <IconBadge>
                <TvIcon className="size-6" />
              </IconBadge>
              <h2 className="text-xl font-bold">{t(lk('tv.browser.title'))}</h2>
            </div>
            <p className="text-muted text-sm leading-relaxed">{t(lk('tv.browser.text'))}</p>
            <AddressBar address={address} />
          </Card>

          <Card>
            <div className="flex items-center gap-4">
              <IconBadge>📲</IconBadge>
              <h2 className="text-xl font-bold">{t(lk('tv.cast.title'))}</h2>
            </div>
            <p className="text-muted text-sm leading-relaxed">{t(lk('tv.cast.text'))}</p>
            <div className="flex flex-wrap gap-2 text-xs font-semibold">
              {['Chromecast', 'AirPlay', 'HDMI'].map((x) => (
                <span key={x} className="border-border bg-bg/50 rounded-full border px-3 py-1">
                  {x}
                </span>
              ))}
            </div>
          </Card>
        </div>
      </section>

      <section className="bg-surface/40 border-border/60 border-y">
        <div className={`${wrap} grid gap-6 py-14 md:grid-cols-2`}>
          <Card>
            <div className="flex items-center gap-4">
              <IconBadge>🎮</IconBadge>
              <h2 className="text-xl font-bold">{t(lk('tv.tips.title'))}</h2>
            </div>
            <CheckList items={(['1', '2', '3'] as const).map((n) => t(lk(`tv.tips.${n}`)))} />
          </Card>
          <div className="flex flex-col justify-center">
            <Callout title={t(lk('tv.limits.title'))}>{t(lk('tv.limits.text'))}</Callout>
          </div>
        </div>
      </section>
    </>
  );
}
