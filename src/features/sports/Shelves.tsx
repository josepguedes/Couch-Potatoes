import { useQuery } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { Alert } from '@/components/ui/Alert';
import { Spinner } from '@/components/ui/Spinner';
import { useI18n } from '@/i18n/i18n';
import type { Addon } from '@/lib/database.types';
import { fetchShelves, type SportsItem } from './sports';

/** An addon's own catalogs: one is picked and its cards drawn, so only those are on the page. */
export function Shelves({
  addon,
  wanted,
  cardOf,
}: {
  addon: Addon;
  /** What was typed in the search, in lower case. */
  wanted: string;
  cardOf: (item: SportsItem) => ReactNode;
}) {
  const { t } = useI18n();
  const [chosen, setChosen] = useState<string | null>(null);
  const shelves = useQuery({
    queryKey: ['sports', 'shelves', addon.id, addon.updated_at],
    queryFn: ({ signal }) => fetchShelves(addon, signal),
    staleTime: 60_000,
    refetchInterval: 2 * 60_000,
    retry: 1,
  });
  if (shelves.isPending) return <Spinner className="text-accent size-8" />;
  if (shelves.isError) return <Alert tone="error">{t('error.generic')}</Alert>;

  // A search leaves only the catalogs that have a match.
  const found = shelves.data
    .map((s) => ({ ...s, items: s.items.filter((m) => m.name.toLowerCase().includes(wanted)) }))
    .filter((s) => s.items.length);
  const open = found.find((s) => s.id === chosen) ?? found[0];
  if (!open) return <p className="text-muted py-8 text-sm">{t('sports.empty')}</p>;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap gap-2">
        {found.map((s) => (
          <button
            key={s.id}
            type="button"
            aria-pressed={s.id === open.id}
            onClick={() => setChosen(s.id)}
            className={`h-9 rounded-full px-4 text-sm font-semibold transition-colors ${
              s.id === open.id ? 'bg-text text-bg' : 'bg-text/[0.07] hover:bg-text/15'
            }`}
          >
            {s.name} <span className="opacity-60">{s.items.length}</span>
          </button>
        ))}
      </div>
      <ul className="grid grid-cols-2 gap-x-4 gap-y-6 md:grid-cols-3 xl:grid-cols-4">
        {open.items.map((m) => (
          <li key={m.id}>{cardOf(m)}</li>
        ))}
      </ul>
    </div>
  );
}
