import { Link, Outlet } from 'react-router-dom';
import { LanguageToggle } from '@/components/LanguageToggle';
import { useI18n } from '@/i18n/i18n';

export function AuthLayout() {
  const { t } = useI18n();

  return (
    <div className="flex min-h-dvh flex-col bg-[radial-gradient(ellipse_at_top,rgba(245,181,68,0.12),transparent_60%)]">
      <header className="flex items-center justify-between px-4 py-4 sm:px-8">
        <Link to="/login" className="flex items-center gap-2 font-semibold">
          <img src="/favicon.svg" alt="" className="size-9" />
          <span>{t('app.name')}</span>
        </Link>
        <LanguageToggle />
      </header>

      <main className="grid flex-1 place-items-center px-4 py-8">
        <div className="border-border bg-surface/80 w-full max-w-sm rounded-2xl border p-6 shadow-2xl shadow-black/40 backdrop-blur sm:p-8">
          <Outlet />
        </div>
      </main>

      <footer className="text-muted px-4 py-4 text-center text-xs">{t('footer.tmdb')}</footer>
    </div>
  );
}
