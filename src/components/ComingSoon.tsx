import type { MessageKey } from '@/i18n/en';
import { useI18n } from '@/i18n/i18n';

export function ComingSoon({ titleKey, phase }: { titleKey: MessageKey; phase: number }) {
  const { t } = useI18n();

  return (
    <section className="grid place-items-center py-24 text-center">
      <h1 className="text-3xl font-bold">{t(titleKey)}</h1>
      <p className="text-muted mt-2">
        {t('common.comingSoon')} — {t('common.comingInPhase', { phase })}
      </p>
    </section>
  );
}
