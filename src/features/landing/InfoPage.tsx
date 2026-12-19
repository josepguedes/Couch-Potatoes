import { Link } from 'react-router-dom';
import { useI18n } from '@/i18n/i18n';
import { CheckList, Card, IconBadge } from './cards';
import { INFO, type InfoKind } from './info';
import { lk, secondaryBtn } from './shared';
import { PageHeader } from './ui';

/** A readable page of sections with a table of contents beside it (privacy, safety, terms). */
export function InfoPage({ kind }: { kind: InfoKind }) {
  const { t } = useI18n();
  const sections = INFO[kind];
  const anchor = (id: string) => `${kind}-${id}`;

  return (
    <>
      <PageHeader title={lk(`${kind}.title`)} sub={lk(`${kind}.sub`)} />
      <div className="mx-auto grid max-w-5xl gap-8 px-4 pb-20 sm:px-8 lg:grid-cols-[13rem_1fr]">
        <nav aria-label={t(lk('toc'))} className="hidden lg:block">
          <div className="sticky top-24">
            <p className="text-muted mb-3 text-xs font-bold tracking-[0.2em] uppercase">
              {t(lk('toc'))}
            </p>
            <ul className="border-border flex flex-col gap-1 border-l">
              {sections.map((s) => (
                <li key={s.id}>
                  <a
                    href={`#${anchor(s.id)}`}
                    className="text-muted hover:text-text hover:border-accent -ml-px block border-l border-transparent py-1.5 pl-4 text-sm transition-colors"
                  >
                    {t(lk(`${kind}.${s.id}.title`))}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </nav>

        <div className="flex flex-col gap-5">
          {sections.map((s) => (
            <Card key={s.id} id={anchor(s.id)} className="scroll-mt-24">
              <div className="flex items-center gap-4">
                <IconBadge>{s.icon}</IconBadge>
                <h2 className="text-xl font-bold">{t(lk(`${kind}.${s.id}.title`))}</h2>
              </div>
              {s.paragraph && (
                <p className="text-muted leading-relaxed">{t(lk(`${kind}.${s.id}.p`))}</p>
              )}
              {s.bullets && (
                <CheckList
                  tone={s.tone}
                  items={Array.from({ length: s.bullets }, (_, i) =>
                    t(lk(`${kind}.${s.id}.b${i + 1}`)),
                  )}
                />
              )}
            </Card>
          ))}
          <p className="text-muted text-center text-sm">{t(lk('updated'))}</p>
          <div className="flex justify-center">
            <Link to="/contact" className={secondaryBtn}>
              {t(lk('nav.contact'))}
            </Link>
          </div>
        </div>
      </div>
    </>
  );
}
