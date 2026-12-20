import { Link } from 'react-router-dom';
import { PotatoLogo } from '@/components/PotatoLogo';
import { useChristmas, useSnow, useSnowAllowed } from '@/features/christmas/christmas';
import type { MessageKey } from '@/i18n/en';
import { useI18n } from '@/i18n/i18n';
import { DownloadLink } from '@/features/landing/DownloadLink';
import { DOWNLOAD_URLS, homePath, inDesktopApp, newsEnabled } from '@/lib/desktop';

const ALL_EXPLORE: { to: string; key: MessageKey }[] = [
  { to: '/home', key: 'nav.home' },
  { to: '/movies', key: 'nav.movies' },
  { to: '/series', key: 'nav.series' },
  { to: '/anime', key: 'nav.anime' },
  { to: '/coming-soon', key: 'nav.comingSoon' },
  { to: '/news', key: 'nav.news' },
  { to: '/search', key: 'nav.search' },
];

const EXPLORE = ALL_EXPLORE.filter((l) => newsEnabled || l.to !== '/news');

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

const ACCOUNT: { to: string; key: MessageKey }[] = [
  { to: '/profile', key: 'nav.profile' },
  { to: '/library', key: 'nav.library' },
  { to: '/library#later', key: 'home.myList' },
  { to: '/help', key: 'nav.help' },
];

const DOWNLOADS: { href: string; key: MessageKey }[] = [
  { href: DOWNLOAD_URLS.macArm, key: 'footer.desktop.mac' },
  { href: DOWNLOAD_URLS.windows, key: 'footer.desktop.windows' },
];
const heading = 'text-xs font-semibold tracking-[0.2em] text-white/50 uppercase';

export function Footer() {
  const { t } = useI18n();
  const christmas = useChristmas();
  const [snow, setSnow] = useSnow();
  const snowAllowed = useSnowAllowed();

  if (inDesktopApp) return null;

  return (
    <footer className="border-border/60 bg-surface/40 border-t pb-24 md:pb-0">
      <div className="mx-auto grid max-w-screen-2xl gap-10 px-4 py-12 sm:grid-cols-2 md:grid-cols-[1.6fr_1fr_1fr_1.3fr] lg:px-8">
        <section className="flex max-w-sm flex-col gap-4 sm:col-span-2 md:col-span-1">
          <Link to={homePath} className="flex w-fit items-center gap-3">
            <PotatoLogo className="size-11" />
            <span className="text-xl font-extrabold tracking-tight">{t('app.name')}</span>
          </Link>
          <p className="text-muted text-sm leading-relaxed">{t('footer.about')}</p>
        </section>

        <nav aria-label={t('footer.explore')} className="flex flex-col gap-3">
          <h2 className={heading}>{t('footer.explore')}</h2>
          <ul className="flex flex-col gap-2.5">
            {EXPLORE.map((l) => (
              <li key={l.to}>
                <Link to={l.to} className={linkClass}>
                  {t(l.key)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex flex-col gap-8">
          <nav aria-label={t('footer.account')} className="flex flex-col gap-3">
            <h2 className={heading}>{t('footer.account')}</h2>
            <ul className="flex flex-col gap-2.5">
              {ACCOUNT.map((l) => (
                <li key={l.to}>
                  <Link to={l.to} className={linkClass}>
                    {t(l.key)}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <section className="flex flex-col gap-3">
            <h2 className={heading}>{t('footer.desktop')}</h2>
            <ul className="flex flex-col gap-2.5">
              {DOWNLOADS.map((d) => (
                <li key={d.href}>
                  <DownloadLink href={d.href} className={linkClass}>
                    ⬇ {t(d.key)}
                  </DownloadLink>
                </li>
              ))}
            </ul>
            <p className="text-muted text-xs">{t('footer.desktop.note')}</p>
          </section>
        </div>

        <section className="hidden flex-col gap-3 md:flex">
          <h2 className={heading}>{t('footer.tips')}</h2>
          <ul className="flex flex-col gap-2.5">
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

      {christmas && (
        <div className="border-border/60 relative border-t bg-gradient-to-r from-[#7a1d1d]/30 via-transparent to-[#1d5a33]/30">
          <svg
            aria-hidden
            viewBox="0 0 1200 24"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-x-0 bottom-full h-4 w-full fill-white/20"
          >
            <path d="M0 24V14Q60 4 130 14T290 12Q360 22 450 11T640 15Q720 3 810 13T990 12Q1070 22 1130 10T1200 13V24Z" />
          </svg>
          <div className="mx-auto flex max-w-screen-2xl flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm lg:px-8">
            <p className="font-semibold">🎄 {t('xmas.footer')}</p>
            {snowAllowed && (
              <button
                type="button"
                aria-pressed={snow}
                onClick={() => setSnow(!snow)}
                className="border-border hover:border-accent flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors"
              >
                <span aria-hidden>❄</span>
                {t(snow ? 'xmas.snowOff' : 'xmas.snowOn')}
              </button>
            )}
          </div>
        </div>
      )}

      <div className="border-border/60 border-t">
        <div className="text-muted mx-auto flex max-w-screen-2xl items-center justify-between gap-4 px-4 py-4 text-xs lg:px-8">
          <p>
            © {new Date().getFullYear()} {t('app.name')} · {t('footer.private')}
          </p>
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="border-border hover:border-accent hover:text-text flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-1.5 font-medium transition-colors"
          >
            <span aria-hidden>↑</span>
            {t('footer.top')}
          </button>
        </div>
      </div>
    </footer>
  );
}
