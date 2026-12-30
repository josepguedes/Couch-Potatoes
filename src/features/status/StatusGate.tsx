import { useSyncExternalStore, type ReactNode } from 'react';
import { router } from '@/app/router';
import { inTvApp } from '@/lib/desktop';
import { useI18n } from '@/i18n/i18n';
import { useThisPlatformDown } from './hooks';
import { currentPlatform, isApp, OPEN_WHILE_DOWN } from './platforms';

const subscribe = (notify: () => void) => (inTvApp ? () => {} : router.subscribe(notify));
/** The apps send people to the website's own page, which is always the live one. */
const STATUS_URL = 'https://couch-potatoes.vercel.app/status';
const STAFF = 'cp-staff-login';
const pathname = () => window.location.pathname;

/** An app that is switched off shows an apology and nothing else, until it is switched back on. */
export function StatusGate({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const down = useThisPlatformDown();
  const path = useSyncExternalStore(subscribe, pathname, () => '/');
  const staff = sessionStorage.getItem(STAFF) === '1';
  const open = OPEN_WHILE_DOWN.test(path) && (staff || !/^\/login/.test(path));
  if (!down || !isApp(currentPlatform()) || open) return children;
  return (
    <main className="bg-bg text-text fixed inset-0 z-[100] grid place-items-center p-6 text-center">
      <div className="flex max-w-lg flex-col items-center gap-5">
        <div aria-hidden className="text-6xl">
          🛠️
        </div>
        <h1 className="text-3xl font-extrabold tracking-tight">{t('down.title')}</h1>
        <p className="text-muted text-lg leading-relaxed">{t('down.body')}</p>
        <a
          href={STATUS_URL}
          target="_blank"
          rel="noreferrer"
          className="bg-accent text-bg rounded-full px-6 py-3 text-sm font-semibold hover:brightness-110"
        >
          {t('down.viewStatus')}
        </a>
        <a
          href="/login"
          onClick={() => sessionStorage.setItem(STAFF, '1')}
          className="text-muted text-xs hover:underline"
        >
          {t('down.staff')}
        </a>
      </div>
    </main>
  );
}
