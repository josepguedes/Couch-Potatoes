import { useSearchParams } from 'react-router-dom';
import { Dropdown } from '@/components/ui/Dropdown';
import { useI18n } from '@/i18n/i18n';
import { useGenres } from '@/lib/tmdb/hooks';
import type { FilterBarProps } from './FilterBar';
import { RATINGS, readFilters, SORTS, writeFilters, YEARS, type Filters } from './filters';

/** The filters on a computer: one quiet pill for each, lit while it is in use. */
export function PcFilters({ kind, showSort = true, hideGenres = [] }: FilterBarProps) {
  const { t } = useI18n();
  const [params, setParams] = useSearchParams();
  const filters = readFilters(params);
  const { genres } = useGenres(kind);
  const set = (patch: Partial<Filters>) =>
    setParams(writeFilters(params, patch), { replace: true });
  const num = (v: string) => (v ? Number(v) : null);
  const all = { id: '', label: t('filters.all') };
  const narrowed = filters.genre || filters.year || filters.rating;
  const pill = (label: string, value: number | null, options: { id: string; label: string }[]) => ({
    label,
    value: String(value ?? ''),
    options: [all, ...options],
    on: value !== null,
  });

  return (
    <div className="flex flex-wrap items-center gap-2">
      {Boolean(narrowed) && (
        <button
          type="button"
          onClick={() => set({ genre: null, year: null, rating: null })}
          className="text-muted hover:text-text h-10 rounded-full px-3 text-sm font-semibold transition-colors"
        >
          {t('filters.clear')}
        </button>
      )}
      <Dropdown
        {...pill(
          t('filters.genre'),
          filters.genre,
          genres
            .filter((g) => !hideGenres.includes(g.id))
            .map((g) => ({ id: String(g.id), label: g.name })),
        )}
        onPick={(v) => set({ genre: num(v) })}
      />
      <Dropdown
        {...pill(
          t('filters.year'),
          filters.year,
          YEARS.map((y) => ({ id: String(y), label: String(y) })),
        )}
        onPick={(v) => set({ year: num(v) })}
      />
      <Dropdown
        {...pill(
          t('filters.rating'),
          filters.rating,
          RATINGS.map((r) => ({ id: String(r), label: `★ ${r}+` })),
        )}
        onPick={(v) => set({ rating: num(v) })}
      />
      {showSort && (
        <Dropdown
          label={t('filters.sort')}
          value={filters.sort}
          options={SORTS.map((s) => ({ id: s, label: t(`filters.sort.${s}`) }))}
          onPick={(v) => set({ sort: v as Filters['sort'] })}
        />
      )}
    </div>
  );
}
