import { Link } from 'react-router-dom';
import { useI18n } from '@/i18n/i18n';
import { env } from '@/lib/env';
import { CheckList, Card, IconBadge } from './cards';
import { lk, primaryBtn, secondaryBtn, wrap } from './shared';
import { PageHeader } from './ui';

export function ContactPage() {
  const { t } = useI18n();
  const mailTo = env.contactEmail
    ? `mailto:${env.contactEmail}?subject=${encodeURIComponent(t('help.mailSubject'))}`
    : null;

  return (
    <>
      <PageHeader title={lk('contact.title')} sub={lk('contact.sub')} />
      <section className={`${wrap} pb-20`}>
        <div className="grid gap-4 md:grid-cols-3">
          <Card>
            <IconBadge>📖</IconBadge>
            <h2 className="text-lg font-bold">{t(lk('contact.before.title'))}</h2>
            <p className="text-muted flex-1 text-sm leading-relaxed">
              {t(lk('contact.before.text'))}
            </p>
            <div className="flex flex-wrap gap-2">
              <Link to="/faq" className={secondaryBtn}>
                {t(lk('nav.faq'))}
              </Link>
              <Link to="/support" className={secondaryBtn}>
                {t(lk('nav.support'))}
              </Link>
            </div>
          </Card>
          <Card>
            <IconBadge>✍️</IconBadge>
            <h2 className="text-lg font-bold">{t(lk('contact.include.title'))}</h2>
            <CheckList
              items={(['1', '2', '3'] as const).map((n) => t(lk(`contact.include.${n}`)))}
            />
          </Card>
          <Card>
            <IconBadge>🗑️</IconBadge>
            <h2 className="text-lg font-bold">{t(lk('contact.data.title'))}</h2>
            <p className="text-muted flex-1 text-sm leading-relaxed">
              {t(lk('contact.data.text'))}
            </p>
            <Link to="/privacy" className="text-accent w-fit text-sm font-semibold hover:underline">
              {t(lk('nav.privacy'))} →
            </Link>
          </Card>
        </div>

        <div className="border-accent/40 from-accent/15 to-surface mx-auto mt-6 flex max-w-3xl flex-col items-center gap-3 rounded-3xl border bg-gradient-to-br p-8 text-center">
          <p className="text-muted text-sm break-all">{env.contactEmail}</p>
          {mailTo ? (
            <a href={mailTo} className={`${primaryBtn} px-7 py-3.5 text-base`}>
              ✉ {t(lk('contact.send'))}
            </a>
          ) : (
            <p className="text-muted text-sm">{t(lk('contact.nomail'))}</p>
          )}
        </div>
      </section>
    </>
  );
}
