import { PhoneIcon } from '@/components/PlatformIcons';
import { useI18n } from '@/i18n/i18n';
import { DOWNLOAD_URLS, type PhoneOs } from '@/lib/desktop';
import { Callout, Steps } from './cards';
import { DownloadLink } from './DownloadLink';
import { lk, primaryBtn, secondaryBtn } from './shared';
import { usePhoneInstall } from './usePhoneInstall';

/** The source the AltStore/SideStore apps read to list, install and renew the iPhone app. */
const sourceUrl = () => `${window.location.origin}/api/altstore`;

/** Phone tab: the Android file, the iPhone file with its 7-day renewal, and the browser fallback. */
export function PhoneDownloads({ phone }: { phone: PhoneOs | null }) {
  const { t } = useI18n();
  const { installed, canInstall, install } = usePhoneInstall();
  const source = encodeURIComponent(sourceUrl());

  const android = (
    <section key="android" className="flex flex-col gap-3">
      <h3 className="text-sm font-bold">{t(lk('dl.phone.android.title'))}</h3>
      <Steps items={(['1', '2', '3'] as const).map((n) => t(lk(`dl.phone.android.${n}`)))} />
      <div>
        <DownloadLink href={DOWNLOAD_URLS.android} className={primaryBtn}>
          <PhoneIcon /> {t(lk('dl.phone.android.btn'))}
        </DownloadLink>
      </div>
    </section>
  );

  const ios = (
    <section key="ios" className="flex flex-col gap-3">
      <h3 className="text-sm font-bold">{t(lk('dl.phone.ios.title'))}</h3>
      <Callout tone="warn" title={t(lk('dl.phone.ios.warn.title'))}>
        {t(lk('dl.phone.ios.warn.text'))}
      </Callout>
      <Steps items={(['1', '2', '3', '4'] as const).map((n) => t(lk(`dl.phone.ios.${n}`)))} />
      <div className="flex flex-wrap gap-3">
        <a href={`sidestore://source?url=${source}`} className={primaryBtn}>
          {t(lk('dl.phone.ios.sidestore'))}
        </a>
        <a href={`altstore://source?url=${source}`} className={secondaryBtn}>
          {t(lk('dl.phone.ios.altstore'))}
        </a>
        <DownloadLink href={DOWNLOAD_URLS.ios} className={secondaryBtn}>
          {t(lk('dl.phone.ios.ipa'))}
        </DownloadLink>
      </div>
    </section>
  );

  return (
    <div className="flex flex-col gap-8">
      {phone === 'ios' ? [ios, android] : [android, ios]}
      <details className="border-border group rounded-2xl border">
        <summary className="flex min-h-12 cursor-pointer items-center justify-between gap-3 px-4 text-sm font-bold">
          {t(lk('dl.phone.web.title'))}
          <span aria-hidden className="text-muted transition-transform group-open:rotate-180">
            ▾
          </span>
        </summary>
        <div className="text-muted flex flex-col gap-2 px-4 pb-4 text-sm leading-relaxed">
          <p>{t(lk('dl.phone.web.ios'))}</p>
          <p>{t(lk('dl.phone.web.android'))}</p>
          {installed ? (
            <p>✓ {t(lk('dl.phone.installed'))}</p>
          ) : canInstall ? (
            <div>
              <button type="button" onClick={() => void install()} className={secondaryBtn}>
                {t(lk('dl.phone.web.title'))}
              </button>
            </div>
          ) : null}
        </div>
      </details>
      <p className="text-muted text-sm leading-relaxed">{t(lk('dl.phone.note'))}</p>
    </div>
  );
}
