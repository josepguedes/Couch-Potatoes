import { Link } from 'react-router-dom';
import { useI18n } from '@/i18n/i18n';
import { useGenres } from '@/lib/tmdb/hooks';

/** TMDB movie genre ids worth a shortcut on the home page. */
const SHORTCUTS = [28, 35, 27, 878, 16, 53, 10749, 99, 18, 10751];

/** One tap from the home page to a genre. */
export function GenreChips() {
  const { t } = useI18n();
  const { genres } = useGenres('movie');
  const named = SHORTCUTS.flatMap((id) => {
    const g = genres.find((x) => x.id === id);
    return g ? [g] : [];
  });
  if (named.length === 0) return null;
  return (
    <nav aria-label={t('home.byGenre')} className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold sm:text-xl">{t('home.byGenre')}</h2>
      <ul className="-mx-4 flex [scrollbar-width:none] gap-2 overflow-x-auto px-4 pb-1 lg:-mx-8 lg:px-8 [&::-webkit-scrollbar]:hidden">
        {named.map((g) => (
          <li key={g.id} className="shrink-0">
            <Link
              to={`/movies?genre=${g.id}`}
              className="border-border bg-surface hover:border-accent hover:bg-accent/10 hover:text-accent inline-flex min-h-10 items-center rounded-full border px-4 text-sm font-medium transition-all hover:-translate-y-0.5"
            >
              {g.name}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
