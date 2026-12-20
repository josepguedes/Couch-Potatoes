import { Link } from 'react-router-dom';
import { NavIcon, type NavIconName } from '@/components/NavIcons';
import type { MessageKey } from '@/i18n/en';
import { useI18n } from '@/i18n/i18n';
import { newsEnabled } from '@/lib/desktop';

const LINKS: { to: string; icon: NavIconName; label: MessageKey }[] = [
  { to: '/movies', icon: 'movies', label: 'nav.movies' },
  { to: '/series', icon: 'series', label: 'nav.series' },
  { to: '/anime', icon: 'anime', label: 'nav.anime' },
  { to: '/coming-soon', icon: 'soon', label: 'nav.comingSoon' },
  { to: '/news', icon: 'news', label: 'nav.news' },
  { to: '/library#later', icon: 'later', label: 'home.myList' },
];

/** Where to go from the home page, one tap away, right under the carousel. */
export function QuickLinks() {
  const { t } = useI18n();
  return (
    <nav aria-label={t('home.quickLinks')} className="-mx-4 lg:-mx-8">
      <ul className="flex [scrollbar-width:none] gap-3 overflow-x-auto px-4 pb-1 lg:px-8 [&::-webkit-scrollbar]:hidden">
        {LINKS.filter((l) => newsEnabled || l.to !== '/news').map((l) => (
          <li key={l.to} className="shrink-0">
            <Link
              to={l.to}
              className="border-border bg-surface hover:border-accent/60 hover:bg-surface-2 group flex min-h-12 items-center gap-2.5 rounded-full border px-5 text-sm font-semibold transition-colors"
            >
              <NavIcon
                name={l.icon}
                className="text-accent size-5 transition-transform group-hover:scale-110"
              />
              {t(l.label)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
