import { Link } from 'react-router-dom';
import { useI18n } from '@/i18n/i18n';

/**
 * The web app while it is down: nothing to browse. The buttons lead out to the public website
 * (its status page and its front page), which keeps working.
 */
export function WebDown() {
  const { t } = useI18n();
  return (
    <main className="bg-bg text-text fixed inset-0 z-[100] grid place-items-center p-6 text-center">
      <div className="cp-panel flex max-w-md flex-col items-center gap-4 p-8">
        <div aria-hidden className="text-5xl">
          🛠️
        </div>
        <h1 className="text-2xl font-extrabold">{t('down.title')}</h1>
        <p className="text-muted leading-relaxed">{t('down.body')}</p>
        <div className="flex flex-wrap justify-center gap-3">
          <Link
            to="/status"
            className="bg-accent text-bg rounded-full px-5 py-2.5 text-sm font-semibold hover:brightness-110"
          >
            {t('down.viewStatus')}
          </Link>
          <Link
            to="/"
            className="border-border rounded-full border px-5 py-2.5 text-sm font-semibold"
          >
            {t('down.website')}
          </Link>
        </div>
      </div>
    </main>
  );
}
