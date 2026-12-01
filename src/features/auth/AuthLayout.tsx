import { PotatoLogo } from '@/components/PotatoLogo';
import { Snowfall } from '@/features/christmas/Snowfall';
import { Outlet } from 'react-router-dom';
import { LanguageToggle } from '@/components/LanguageToggle';
import { useI18n } from '@/i18n/i18n';
import { PosterWall } from './PosterWall';

/** Posters sliding behind: who we are on the left, the form on the right (stacked on a phone). */
export function AuthLayout() {
  const { t } = useI18n();

  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden">
      <PosterWall />
      <Snowfall />

      <header className="relative flex items-center justify-end px-4 py-4 sm:px-8">
        <LanguageToggle />
      </header>

      <main className="relative mx-auto grid w-full max-w-6xl flex-1 items-center gap-6 px-4 py-2 sm:px-8 lg:grid-cols-[1fr_24rem] lg:gap-16 lg:py-6">
        <section className="cp-stagger mx-auto flex max-w-lg flex-col items-center gap-2 text-center lg:mx-0 lg:items-start lg:gap-5 lg:text-left">
          <PotatoLogo className="size-16 drop-shadow-[0_8px_24px_rgba(245,181,68,0.35)] lg:size-20" />
          <p className="text-3xl leading-tight font-extrabold tracking-tight lg:text-5xl">
            {t('app.name')}
          </p>
          <p className="text-text/80 text-sm leading-relaxed lg:text-lg">{t('auth.tagline')}</p>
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
