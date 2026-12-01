import { Link } from 'react-router-dom';
import { PotatoLogo } from '@/components/PotatoLogo';
import { useI18n } from '@/i18n/i18n';
import { useChristmas } from './christmas';

/** A festive hello at the top of the home page, with a shortcut to Christmas titles. */
export function ChristmasBanner() {
  const { t } = useI18n();
  if (!useChristmas()) return null;
  return (
    <section className="relative flex flex-col items-center gap-4 overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-r from-[#7a1d1d]/70 via-[#14201a]/80 to-[#1d5a33]/70 p-5 text-center sm:flex-row sm:text-left">
      <PotatoLogo className="size-16 shrink-0 drop-shadow-lg" />
      <div className="flex-1">
        <h2 className="text-lg font-extrabold sm:text-xl">{t('xmas.title')}</h2>
        <p className="text-sm text-white/80">{t('xmas.text')}</p>
      </div>
      <Link
        to="/search?q=christmas"
        className="bg-accent text-bg hover:bg-accent-strong inline-flex h-11 shrink-0 items-center rounded-full px-5 text-sm font-bold transition-colors"
      >
        {t('xmas.cta')}
      </Link>
    </section>
  );
}
