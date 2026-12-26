import { Link } from 'react-router-dom';
import { newsEnabled } from '@/lib/desktop';
import { env } from '@/lib/env';
import { useI18n } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/en';

const FAQ: { q: MessageKey; a: MessageKey }[] = [
  { q: 'help.q.noSource', a: 'help.a.noSource' },
  { q: 'help.q.subtitles', a: 'help.a.subtitles' },
  { q: 'help.q.stuck', a: 'help.a.stuck' },
  { q: 'help.q.server', a: 'help.a.server' },
  { q: 'help.q.later', a: 'help.a.later' },
  { q: 'help.q.profile', a: 'help.a.profile' },
  { q: 'help.q.news', a: 'help.a.news' },
  { q: 'help.q.access', a: 'help.a.access' },
];

const KEYS: { keys: string[]; label: MessageKey }[] = [
  { keys: ['/'], label: 'footer.tip.search' },
  { keys: ['Space'], label: 'footer.tip.play' },
  { keys: ['←', '→'], label: 'footer.tip.seek' },
  { keys: ['F'], label: 'footer.tip.fullscreen' },
  { keys: ['C'], label: 'footer.tip.subtitles' },
];

export function HelpPage() {
  const { t } = useI18n();
  const email = env.contactEmail;
  const subject = encodeURIComponent(t('help.mailSubject'));

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-10">
      <header>
        <h1 className="text-3xl font-black tracking-tight sm:text-4xl">{t('help.title')}</h1>
        <p className="text-muted mt-1">{t('help.subtitle')}</p>
      </header>

      <section aria-labelledby="faq" className="flex flex-col gap-3">
        <h2 id="faq" className="text-xl font-bold">
          {t('help.faq')}
        </h2>
        <div className="flex flex-col gap-2">
          {FAQ.filter((f) => newsEnabled || f.q !== 'help.q.news').map((f) => (
            <details
              key={f.q}
              className="bg-surface border-border open:border-accent/50 group rounded-xl border"
            >
              <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 px-4 font-semibold [&::-webkit-details-marker]:hidden">
                {t(f.q)}
                <span aria-hidden className="text-accent transition-transform group-open:rotate-45">
                  +
                </span>
              </summary>
              <p className="text-muted px-4 pb-4 text-sm leading-relaxed">{t(f.a)}</p>
            </details>
          ))}
        </div>
      </section>

      <section aria-labelledby="keys" className="flex flex-col gap-3">
        <h2 id="keys" className="text-xl font-bold">
          {t('footer.tips')}
        </h2>
        <ul className="bg-surface border-border grid gap-3 rounded-2xl border p-4 sm:grid-cols-2">
          {KEYS.map((k) => (
            <li key={k.label} className="flex items-center gap-3 text-sm">
              <span className="flex w-24 shrink-0 gap-1">
                {k.keys.map((key) => (
                  <kbd
                    key={key}
                    className="border-border bg-surface-2 min-w-6 rounded-md border px-1.5 py-0.5 text-center text-[11px] font-semibold"
                  >
                    {key}
                  </kbd>
                ))}
              </span>
              <span className="text-muted">{t(k.label)}</span>
            </li>
          ))}
        </ul>
      </section>

      <section
        aria-labelledby="contact"
        className="from-accent/15 to-surface border-border flex flex-col gap-4 rounded-3xl border bg-gradient-to-br p-6 sm:p-8"
      >
        <div>
          <h2 id="contact" className="text-xl font-bold">
            {t('help.contact')}
          </h2>
          <p className="text-muted mt-1 text-sm">{t('help.contactHint')}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          {email ? (
            <a
              href={`mailto:${email}?subject=${subject}`}
              className="bg-accent text-bg hover:bg-accent-strong rounded-full px-5 py-2.5 text-sm font-bold"
            >
              {t('help.email')} · {email}
            </a>
          ) : (
            <p className="bg-surface rounded-xl px-4 py-3 text-sm">{t('help.askAdmin')}</p>
          )}
          {newsEnabled && (
            <Link
              to="/news"
              className="border-border hover:border-accent hover:text-accent rounded-full border px-5 py-2.5 text-sm font-semibold transition-colors"
            >
              {t('nav.news')}
            </Link>
          )}
        </div>
      </section>
    </div>
  );
}
