import { useI18n } from '@/i18n/i18n';
import { FeatureGrid, HowSteps } from './sections';
import { lk, sectionTitle, wrap } from './shared';
import { PageHeader } from './ui';

export function AboutPage() {
  const { t } = useI18n();
  return (
    <>
      <PageHeader title={lk('about.title')} />
      <section className={`${wrap} pb-16`}>
        <div className="border-border bg-surface mx-auto max-w-3xl rounded-3xl border p-8 text-center sm:p-12">
          <p className="text-text/85 text-lg leading-relaxed">{t(lk('about.text1'))}</p>
          <p className="text-muted mt-4 leading-relaxed">{t(lk('about.text2'))}</p>
        </div>
      </section>
      <section className={`${wrap} pb-20`}>
        <h2 className={`${sectionTitle} mb-8 text-center`}>{t(lk('features.title'))}</h2>
        <FeatureGrid />
      </section>
      <section className="bg-surface/40 border-border/60 border-y">
        <div className={`${wrap} py-20`}>
          <div className="mb-10 text-center">
            <h2 className={sectionTitle}>{t(lk('how.title'))}</h2>
            <p className="text-muted mt-2">{t(lk('how.sub'))}</p>
          </div>
          <HowSteps />
        </div>
      </section>
    </>
  );
}
