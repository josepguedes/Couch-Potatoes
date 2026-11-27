import { Link, Outlet } from 'react-router-dom';
import { LanguageToggle } from '@/components/LanguageToggle';
import { useI18n } from '@/i18n/i18n';
import { PosterWall } from './PosterWall';

/** Posters sliding behind: who we are on the left, the form on the right (stacked on a phone). */
export function AuthLayout() {
  const { t } = useI18n();

  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden">
      <PosterWall />

      <header className="relative flex items-center justify-between px-4 py-4 sm:px-8 lg:justify-end">
        <Link to="/login" className="flex items-center gap-2 font-semibold lg:hidden">
          <img src="/favicon.svg" alt="" className="size-9" />
          <span>{t('app.name')}</span>
        </Link>
        <LanguageToggle />
      </header>

      <main className="relative mx-auto grid w-full max-w-6xl flex-1 items-center gap-10 px-4 py-6 sm:px-8 lg:grid-cols-[1fr_24rem] lg:gap-16">
        <section className="hidden max-w-lg animate-[cp-appear_.5s_ease-out] flex-col gap-5 lg:flex">
          <img
            src="/favicon.svg"
            alt=""
            className="size-20 drop-shadow-[0_8px_24px_rgba(245,181,68,0.35)]"
          />
          <h1 className="text-5xl leading-tight font-extrabold tracking-tight">{t('app.name')}</h1>
          <p className="text-text/80 text-lg leading-relaxed">{t('auth.tagline')}</p>
        </section>

        <div className="border-border bg-surface/90 mx-auto w-full max-w-sm animate-[cp-appear_.4s_ease-out] rounded-2xl border p-6 shadow-2xl shadow-black/50 backdrop-blur-md sm:p-8 lg:mx-0 lg:justify-self-end">
          <Outlet />
        </div>
      </main>

      <footer className="text-muted relative px-4 py-4 text-center text-xs">
        {t('footer.tmdb')}
      </footer>
    </div>
  );
}
