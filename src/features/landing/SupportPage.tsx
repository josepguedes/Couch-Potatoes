import { Link } from 'react-router-dom';
import { useI18n } from '@/i18n/i18n';
import { env } from '@/lib/env';
import { Card, IconBadge } from './cards';
import { lk, primaryBtn, secondaryBtn, wrap } from './shared';
import { PageHeader } from './ui';

const PROBLEMS = [
  { id: 'p1', icon: '⏳' },
  { id: 'p2', icon: '💬' },
  { id: 'p3', icon: '💻' },
] as const;

export function SupportPage() {
  const { t } = useI18n();
  const mailTo = env.contactEmail
    ? `mailto:${env.contactEmail}?subject=${encodeURIComponent(t('help.mailSubject'))}`
    : null;

  return (
    <>
      <PageHeader title={lk('support.title')} sub={lk('support.sub')} />
      <section className={`${wrap} pb-20`}>
        <div className="grid gap-4 md:grid-cols-3">
          {PROBLEMS.map((p) => (
            <Card key={p.id}>
              <IconBadge>{p.icon}</IconBadge>
              <h2 className="text-lg font-bold">{t(lk(`support.${p.id}.title`))}</h2>
              <p className="text-muted text-sm leading-relaxed">{t(lk(`support.${p.id}.text`))}</p>
            </Card>
          ))}
        </div>
        {mailTo && (
          <div className="border-accent/40 from-accent/15 to-surface mx-auto mt-6 flex max-w-3xl flex-col items-center gap-3 rounded-3xl border bg-gradient-to-br p-8 text-center">
            <h2 className="text-xl font-bold">{t(lk('support.contact.title'))}</h2>
            <p className="text-muted text-sm">{t(lk('support.contact.text'))}</p>
            <a href={mailTo} className={primaryBtn}>
              ✉ {t(lk('support.contact.cta'))}
            </a>
          </div>
        )}
        <div className="mt-10 flex flex-wrap justify-center gap-3">
          <Link to="/faq" className={secondaryBtn}>
            {t(lk('nav.faq'))}
          </Link>
          <Link to="/contact" className={secondaryBtn}>
            {t(lk('nav.contact'))}
          </Link>
          <Link to="/download" className={secondaryBtn}>
            {t(lk('nav.download'))}
          </Link>
        </div>
      </section>
    </>
  );
}
