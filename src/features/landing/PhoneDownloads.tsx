import { PhoneIcon } from '@/components/PlatformIcons';
import { useI18n } from '@/i18n/i18n';
import type { PhoneOs } from '@/lib/desktop';
import { Steps } from './cards';
import { lk, primaryBtn } from './shared';
import { usePhoneInstall } from './usePhoneInstall';

const STEPS = { ios: ['1', '2', '3', '4'], android: ['1', '2', '3'] } as const;

/** A phone: the site installs as an app, with the steps for that phone. */
export function PhoneDownloads({ os }: { os: PhoneOs }) {
  const { t } = useI18n();
  const { installed, canInstall, install } = usePhoneInstall();
  return (
    <div className="flex flex-col gap-8">
      <Steps items={STEPS[os].map((n) => t(lk(`dl.phone.${os}.${n}`)))} />
      {installed ? (
        <p className="text-muted text-sm">✓ {t(lk('dl.phone.installed'))}</p>
      ) : canInstall ? (
        <div>
          <button type="button" onClick={() => void install()} className={primaryBtn}>
            <PhoneIcon /> {t(lk('dl.phone.btn'))}
          </button>
        </div>
      ) : null}
      <p className="text-muted text-sm leading-relaxed">{t(lk('dl.phone.note'))}</p>
    </div>
  );
}
