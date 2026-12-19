import { useI18n } from '@/i18n/i18n';

/** Small "BETA" pill that sits next to the app's name. */
export function BetaBadge({ className = '' }: { className?: string }) {
  const { t } = useI18n();
  return (
    <span
      className={`border-accent/50 bg-accent/15 text-accent rounded-md border px-1.5 py-0.5 text-[10px] leading-none font-black tracking-widest uppercase ${className}`}
    >
      {t('beta.badge')}
    </span>
  );
}
