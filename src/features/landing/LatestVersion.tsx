import { useQuery } from '@tanstack/react-query';
import { useI18n } from '@/i18n/i18n';
import { parseRelease } from './release';
import { lk } from './shared';

const LATEST = 'https://api.github.com/repos/josepguedes/Couch-Potatoes/releases/latest';

/**
 * The version the download buttons give right now, asked to GitHub (where they point): a new
 * release shows by itself. Without an answer there is nothing here, never an old number.
 */
export function LatestVersion() {
  const { t, lang } = useI18n();
  const { data } = useQuery({
    queryKey: ['latest-release'],
    queryFn: async ({ signal }) => {
      const res = await fetch(LATEST, { signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return parseRelease(await res.json());
    },
    // GitHub answers 60 questions an hour to each connection.
    staleTime: 5 * 60_000,
    refetchInterval: 10 * 60_000,
    refetchOnWindowFocus: true,
  });
  if (!data) return null;
  const date = new Intl.DateTimeFormat(lang === 'pt' ? 'pt-PT' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(data.date);
  return (
    <p className="text-muted flex items-center gap-2 text-xs">
      <span aria-hidden className="size-2 rounded-full bg-emerald-400" />
      <span>
        {t(lk('dl.latest'))} <b className="text-text font-semibold">v{data.version}</b> · {date}
      </span>
    </p>
  );
}
