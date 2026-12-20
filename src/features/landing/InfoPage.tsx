import { Link } from 'react-router-dom';
import { useI18n } from '@/i18n/i18n';
import { INFO, type InfoKind } from './info';
import { lk } from './shared';

/** A clean reading page (privacy, safety, terms): plain headings and text, contents on the side. */
export function InfoPage({ kind }: { kind: InfoKind }) {
  const { t } = useI18n();
  const sections = INFO[kind];
  const anchor = (id: string) => `${kind}-${id}`;

  return (
    <div className="mx-auto max-w-5xl px-4 pt-14 pb-24 sm:px-8 sm:pt-20">
      <header className="max-w-2xl">
        <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl">
          {t(lk(`${kind}.title`))}
        </h1>
        <p className="text-muted mt-4 text-lg leading-relaxed">{t(lk(`${kind}.sub`))}</p>
        <p className="text-muted/70 mt-3 text-sm">{t(lk('updated'))}</p>
      </header>

      <div className="mt-14 grid gap-12 lg:grid-cols-[12rem_1fr] lg:gap-16">
        <nav aria-label={t(lk('toc'))} className="hidden lg:block">
          <div className="sticky top-24">
            <p className="text-muted/70 mb-4 text-xs font-semibold tracking-[0.2em] uppercase">
              {t(lk('toc'))}
            </p>
            <ol className="flex flex-col gap-2.5">
              {sections.map((s, i) => (
                <li key={s.id} className="flex gap-3 text-sm">
                  <span className="text-muted/50 tabular-nums">
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <a
                    href={`#${anchor(s.id)}`}
                    className="text-muted hover:text-text transition-colors"
                  >
                    {t(lk(`${kind}.${s.id}.title`))}
                  </a>
                </li>
              ))}
            </ol>
          </div>
        </nav>

        <div className="divide-border divide-y">
          {sections.map((s, i) => (
            <section
              key={s.id}
              id={anchor(s.id)}
              className="scroll-mt-24 py-10 first:pt-0 last:pb-0"
            >
              <p className="text-accent mb-2 text-xs font-semibold tracking-widest tabular-nums">
                {String(i + 1).padStart(2, '0')}
              </p>
              <h2 className="text-2xl font-bold tracking-tight">
                {t(lk(`${kind}.${s.id}.title`))}
              </h2>
              {s.paragraph && (
                <p className="text-text/75 mt-4 max-w-2xl leading-7">
                  {t(lk(`${kind}.${s.id}.p`))}
                </p>
              )}
              {s.bullets && (
                <ul className="mt-4 flex max-w-2xl flex-col gap-3">
                  {Array.from({ length: s.bullets }, (_, n) => (
                    <li key={n} className="text-text/75 flex gap-3 leading-7">
                      <span
                        aria-hidden
                        className="bg-accent/70 mt-3 size-1.5 shrink-0 rounded-full"
                      />
                      {t(lk(`${kind}.${s.id}.b${n + 1}`))}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>
      </div>

      <p className="border-border mt-16 border-t pt-8 text-sm">
        <Link to="/contact" className="text-accent font-semibold hover:underline">
          {t(lk('nav.contact'))} →
        </Link>
      </p>
    </div>
  );
}
