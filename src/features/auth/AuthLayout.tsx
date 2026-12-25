import { BetaBadge } from '@/components/BetaBadge';
import { PotatoLogo } from '@/components/PotatoLogo';
import { Snowfall } from '@/features/christmas/Snowfall';
import { Link, Outlet } from 'react-router-dom';
import { LanguageToggle } from '@/components/LanguageToggle';
import { useI18n } from '@/i18n/i18n';
import { lk } from '@/features/landing/shared';
import { inDesktopApp } from '@/lib/desktop';
import { usePcLook } from '@/app/pcLook';
import { SiteLight } from '@/features/landing/SiteLight';

const LINKS = [
  { to: '/about', key: 'nav.about' },
  { to: '/faq', key: 'nav.faq' },
  { to: '/support', key: 'nav.support' },
  { to: '/privacy', key: 'nav.privacy' },
] as const;

/** The light of this week's film behind: who we are on the left, the form on the right (stacked on a phone). */
export function AuthLayout() {
  const { t } = useI18n();
  usePcLook();

  return (
    <div className="relative isolate flex min-h-dvh flex-col overflow-hidden">
      <SiteLight />
      <Snowfall />

      <header className="relative flex items-center justify-between px-4 py-4 sm:px-8">
        {inDesktopApp ? (
          // The app is only sign-in and the films; the rest of the story is on the website.
          <a
            href="/"
            target="_blank"
            rel="noreferrer"
            className="border-border bg-surface/70 hover:border-accent hover:text-accent inline-flex min-h-10 items-center gap-2 rounded-full border px-4 text-sm font-semibold backdrop-blur transition-colors"
          >
            {t(lk('nav.moreInfo'))} ↗
          </a>
        ) : (
          <Link
            to="/"
            className="border-border bg-surface/70 hover:border-accent hover:text-accent inline-flex min-h-10 items-center gap-2 rounded-full border px-4 text-sm font-semibold backdrop-blur transition-colors"
          >
            ← {t(lk('nav.aboutApp'))}
          </Link>
        )}
        <LanguageToggle />
      </header>

      <main className="relative mx-auto grid w-full max-w-6xl flex-1 items-center gap-6 px-4 py-2 sm:px-8 lg:grid-cols-[1fr_24rem] lg:gap-16 lg:py-6">
        <section className="cp-stagger mx-auto flex max-w-lg flex-col items-center gap-2 text-center lg:mx-0 lg:items-start lg:gap-5 lg:text-left">
          <PotatoLogo className="size-16 drop-shadow-[0_8px_24px_rgba(245,181,68,0.35)] lg:size-20" />
          <p className="flex items-center gap-3 text-3xl leading-tight font-extrabold tracking-tight lg:text-5xl">
            {t('app.name')}
            <BetaBadge className="text-xs" />
          </p>
          <p className="text-text/80 text-sm leading-relaxed lg:text-lg">{t('auth.tagline')}</p>
        </section>

        <div className="border-border bg-surface/90 mx-auto w-full max-w-sm animate-[cp-appear_.4s_ease-out] rounded-2xl border p-6 shadow-2xl shadow-black/50 sm:p-8 lg:mx-0 lg:justify-self-end">
          <Outlet />
        </div>
      </main>

      <footer className="text-muted relative flex flex-col items-center gap-2 px-4 py-4 text-center text-xs">
        {!inDesktopApp && (
          <nav className="flex flex-wrap justify-center gap-x-5 gap-y-1">
            {LINKS.map((l) => (
              <Link key={l.to} to={l.to} className="hover:text-text">
                {t(lk(l.key))}
              </Link>
            ))}
          </nav>
        )}
        {t('footer.tmdb')}
      </footer>
    </div>
  );
}
