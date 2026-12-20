import { AppleIcon, WindowsIcon } from '@/components/PlatformIcons';
import { useI18n } from '@/i18n/i18n';
import { detectOs, DOWNLOAD_URLS } from '@/lib/desktop';
import type { MessageKey } from '@/i18n/en';
import { DownloadLink } from './DownloadLink';
import { lk, primaryBtn, secondaryBtn } from './shared';

/** Page title block used at the top of each public page. */
export function PageHeader({ title, sub }: { title: MessageKey; sub?: MessageKey }) {
  const { t } = useI18n();
  return (
    <header className="mx-auto max-w-3xl px-4 pt-14 pb-10 text-center sm:px-8 sm:pt-20">
      <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl">{t(title)}</h1>
      {sub && <p className="text-muted mt-4 text-lg leading-relaxed">{t(sub)}</p>}
    </header>
  );
}

/** Mac and Windows buttons with their logos; the visitor's system comes first, highlighted. */
export function DownloadButtons({ withIntel = false }: { withIntel?: boolean }) {
  const { t } = useI18n();
  const os = detectOs(typeof navigator === 'undefined' ? '' : navigator.userAgent);
  const mac = (
    <DownloadLink
      key="mac"
      href={DOWNLOAD_URLS.macArm}
      className={os === 'mac' ? primaryBtn : secondaryBtn}
    >
      <AppleIcon /> {t('footer.desktop.mac')}
    </DownloadLink>
  );
  const win = (
    <DownloadLink
      key="win"
      href={DOWNLOAD_URLS.windows}
      className={os === 'windows' ? primaryBtn : secondaryBtn}
    >
      <WindowsIcon /> {t('footer.desktop.windows')}
    </DownloadLink>
  );
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-3">{os === 'windows' ? [win, mac] : [mac, win]}</div>
      {withIntel && (
        <DownloadLink
          href={DOWNLOAD_URLS.macIntel}
          className="text-muted hover:text-text w-fit text-xs underline"
        >
          {t(lk('app.macIntel'))}
        </DownloadLink>
      )}
    </div>
  );
}
