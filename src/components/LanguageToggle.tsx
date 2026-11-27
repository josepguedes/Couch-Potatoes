import type { Language } from '@/lib/database.types';
import { useI18n } from '@/i18n/i18n';

/** EN ⇄ PT switch. Pass `onChange` to also persist the choice (e.g. to the profile). */
export function LanguageToggle({ onChange }: { onChange?: (lang: Language) => void }) {
  const { lang, setLang, t } = useI18n();
  const next: Language = lang === 'en' ? 'pt' : 'en';

  return (
    <button
      type="button"
      onClick={() => (onChange ?? setLang)(next)}
      className="border-border text-muted hover:border-accent hover:text-text min-h-9 rounded-lg border px-2.5 py-1.5 text-xs font-semibold tracking-wide uppercase"
      aria-label={`${t('lang.label')}: ${t(`lang.${lang}`)}. ${t(`lang.${next}`)}?`}
      title={t(`lang.${next}`)}
    >
      {lang === 'en' ? 'EN' : 'PT'}
    </button>
  );
}
