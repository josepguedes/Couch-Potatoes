import { Link } from 'react-router-dom';
import { useI18n } from '@/i18n/i18n';
import { lk, secondaryBtn } from './shared';
import { PageHeader } from './ui';

const FAQ = ['1', '2', '3', '4', '5', '6', '7', '8'] as const;

export function FaqPage() {
  const { t } = useI18n();
  return (
    <>
      <PageHeader title={lk('faq.title')} />
      <section className="mx-auto max-w-3xl px-4 pb-20 sm:px-8">
        <div className="flex flex-col gap-3">
          {FAQ.map((n) => (
            <details
              key={n}
              className="border-border from-surface to-surface/50 group open:border-accent/50 open:shadow-accent/10 rounded-2xl border bg-gradient-to-b px-5 py-4 shadow-lg shadow-transparent transition-all"
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold">
                {t(lk(`faq.${n}.q`))}
                <span
                  aria-hidden
                  className="text-accent text-xl transition-transform group-open:rotate-45"
                >
                  +
                </span>
              </summary>
              <p className="text-muted mt-3 text-sm leading-relaxed">{t(lk(`faq.${n}.a`))}</p>
            </details>
          ))}
        </div>
        <div className="mt-10 flex justify-center">
          <Link to="/support" className={secondaryBtn}>
            {t(lk('nav.support'))}
          </Link>
        </div>
      </section>
    </>
  );
}
