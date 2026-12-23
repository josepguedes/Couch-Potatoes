import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { useI18n } from '@/i18n/i18n';
import { detectPhone, inMobileApp } from '@/lib/desktop';
import { markRenewed, renewDue, snoozeRenew } from './renew';

const onIphoneApp = () =>
  inMobileApp && detectPhone(navigator.userAgent, navigator.maxTouchPoints) === 'ios';

/** iPhone app only: a sideloaded app dies after 7 days, so from day 5 a bar asks to renew it. */
export function IosRenewNotice() {
  const { t } = useI18n();
  const [due, setDue] = useState(() => onIphoneApp() && renewDue(Date.now(), localStorage));
  if (!due) return null;
  return (
    <div
      role="status"
      className="bg-surface border-border fixed inset-x-3 bottom-20 z-50 mx-auto flex max-w-md flex-col gap-3 rounded-2xl border p-4 shadow-xl"
    >
      <div>
        <p className="font-bold">{t('mobile.renew.title')}</p>
        <p className="text-muted mt-1 text-sm">{t('mobile.renew.text')}</p>
      </div>
      <div className="flex gap-2">
        <Button
          onClick={() => {
            markRenewed(Date.now(), localStorage);
            setDue(false);
          }}
        >
          {t('mobile.renew.done')}
        </Button>
        <Button
          variant="ghost"
          onClick={() => {
            snoozeRenew(Date.now(), localStorage);
            setDue(false);
          }}
        >
          {t('mobile.renew.later')}
        </Button>
      </div>
    </div>
  );
}
