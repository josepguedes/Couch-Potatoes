import { Link } from 'react-router-dom';
import { PotatoLogo } from '@/components/PotatoLogo';
import type { MessageKey } from '@/i18n/en';
import { useI18n } from '@/i18n/i18n';

const EXPLORE: { to: string; key: MessageKey }[] = [
  { to: '/', key: 'nav.home' },
  { to: '/movies', key: 'nav.movies' },
  { to: '/series', key: 'nav.series' },
  { to: '/anime', key: 'nav.anime' },
  { to: '/coming-soon', key: 'nav.comingSoon' },
  { to: '/search', key: 'nav.search' },
];

const TIPS: { keys: string[]; label: MessageKey }[] = [
  { keys: ['/'], label: 'footer.tip.search' },
  { keys: ['Space'], label: 'footer.tip.play' },
  { keys: ['←', '→'], label: 'footer.tip.seek' },
  { keys: ['F'], label: 'footer.tip.fullscreen' },
  { keys: ['C'], label: 'footer.tip.subtitles' },
];

const linkClass =
  'text-muted hover:text-text w-fit text-sm underline-offset-4 transition-colors hover:underline';

function Kbd({ children }: { children: string }) {
  return (
    <kbd className="border-border bg-surface-2 text-text min-w-6 rounded-md border px-1.5 py-0.5 text-center font-sans text-[11px] font-semibold shadow-[0_1px_0_var(--color-border)]">
      {children}
    </kbd>
  );
}

export function Footer() {
  const { t } = useI18n();

  return (
    <footer className="border-border/60 from-surface/60 border-t bg-gradient-to-b to-transparent pb-24 md:pb-0">
      <div className="mx-auto grid max-w-screen-2xl gap-10 px-4 py-10 md:grid-cols-[1.4fr_1fr_1.2fr] lg:px-8">
        <section className="flex max-w-sm flex-col gap-3">
          <Link to="/" className="flex w-fit items-center gap-2.5">
            <PotatoLogo className="size-10 drop-shadow-[0_4px_12px_rgba(245,181,68,0.3)]" />
            <span className="text-lg font-bold">{t('app.name')}</span>
          </Link>
          <p className="text-muted text-sm leading-relaxed">{t('footer.about')}</p>
        </section>

        <nav aria-label={t('footer.explore')} className="flex flex-col gap-2.5">
          <h2 className="text-xs font-semibold tracking-widest text-white/60 uppercase">
            {t('footer.explore')}
          </h2>
          <ul className="grid grid-cols-2 gap-x-8 gap-y-2.5">
            {EXPLORE.map((l) => (
              <li key={l.to}>
                <Link to={l.to} className={linkClass}>
                  {t(l.key)}
                </Link>
              </li>
            ))}
            <li>
              <Link to="/profile" className={linkClass}>
                {t('nav.profile')}
              </Link>
            </li>
          </ul>
        </nav>

        <section className="hidden flex-col gap-2.5 md:flex">
          <h2 className="text-xs font-semibold tracking-widest text-white/60 uppercase">
            {t('footer.tips')}
          </h2>
          <ul className="flex flex-col gap-2">
            {TIPS.map((tip) => (
              <li key={tip.label} className="flex items-center gap-3 text-sm">
                <span className="flex w-20 shrink-0 gap-1">
                  {tip.keys.map((k) => (
                    <Kbd key={k}>{k}</Kbd>
                  ))}
                </span>
                <span className="text-muted">{t(tip.label)}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="border-border/60 border-t">
        <div className="text-muted mx-auto flex max-w-screen-2xl flex-col gap-3 px-4 py-5 text-xs md:flex-row md:items-center md:justify-between lg:px-8">
          <div className="flex flex-col gap-1">
            <p>
              <a
                href="https://www.themoviedb.org/"
                target="_blank"
                rel="noreferrer"
                className="text-text font-semibold underline-offset-2 hover:underline"
              >
                TMDB
              </a>{' '}
              — {t('footer.tmdb')}
            </p>
            <p>
              © {new Date().getFullYear()} {t('app.name')} · {t('footer.private')} ·{' '}
              {t('footer.made')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="border-border hover:border-accent hover:text-text flex w-fit items-center gap-2 rounded-full border px-4 py-2 font-medium transition-colors"
          >
            <span aria-hidden>↑</span>
            {t('footer.top')}
          </button>
        </div>
      </div>
    </footer>
  );
}
