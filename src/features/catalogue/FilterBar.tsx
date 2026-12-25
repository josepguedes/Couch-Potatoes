import type { ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useI18n } from '@/i18n/i18n';
import { onPhone } from '@/lib/phone';
import { useGenres } from '@/lib/tmdb/hooks';
import type { MediaKind } from '@/lib/tmdb/types';
import { PcFilters } from './PcFilters';
import { RATINGS, readFilters, SORTS, writeFilters, YEARS, type Filters } from './filters';

function Select({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  children: ReactNode;
}) {
  return (
    <label className="text-muted phone:relative phone:shrink-0 flex min-w-0 flex-col gap-1 text-xs font-medium">
      <span className="phone:sr-only">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`border-border bg-surface text-text focus:border-accent phone:min-h-10 phone:max-w-44 phone:rounded-full phone:font-semibold ${value && value !== 'popularity' ? 'phone:border-accent phone:text-accent' : ''} min-h-11 min-w-0 rounded-lg border px-3 text-sm focus:outline-none`}
      >
        {children}
      </select>
    </label>
  );
}

export type FilterBarProps = {
  kind: MediaKind;
  showSort?: boolean;
  /** Genre ids to hide (e.g. Animation on the anime page, where it's implied). */
  hideGenres?: number[];
};

/** Genre / year / rating / sort, stored in the URL so back/forward and sharing work. */
export function FilterBar(props: FilterBarProps) {
  return onPhone ? <PhoneFilters {...props} /> : <PcFilters {...props} />;
}

function PhoneFilters({ kind, showSort = true, hideGenres = [] }: FilterBarProps) {
  const { t } = useI18n();
  const [params, setParams] = useSearchParams();
  const filters = readFilters(params);
  const { genres } = useGenres(kind);

  const set = (patch: Partial<Filters>) =>
    setParams(writeFilters(params, patch), { replace: true });
  const num = (v: string) => (v ? Number(v) : null);
  const active = filters.genre || filters.year || filters.rating || filters.sort !== 'popularity';

  return (
    <div className="phone:-mx-4 phone:flex phone:max-w-[100vw] phone:flex-nowrap phone:gap-2 phone:overflow-x-auto phone:px-4 phone:[scrollbar-width:none] grid grid-cols-2 items-end gap-3 sm:flex sm:flex-wrap">
      <Select
        label={t('filters.genre')}
        value={String(filters.genre ?? '')}
        onChange={(v) => set({ genre: num(v) })}
      >
        <option value="">{t('filters.genre')}</option>
        {genres
          .filter((g) => !hideGenres.includes(g.id))
          .map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
      </Select>
      <Select
        label={t('filters.year')}
        value={String(filters.year ?? '')}
        onChange={(v) => set({ year: num(v) })}
      >
        <option value="">{t('filters.year')}</option>
        {YEARS.map((y) => (
          <option key={y} value={y}>
            {y}
          </option>
        ))}
      </Select>
      <Select
        label={t('filters.rating')}
        value={String(filters.rating ?? '')}
        onChange={(v) => set({ rating: num(v) })}
      >
        <option value="">{t('filters.rating')}</option>
        {RATINGS.map((r) => (
          <option key={r} value={r}>
            ★ {r}+
          </option>
        ))}
      </Select>
      {showSort && (
        <Select
          label={t('filters.sort')}
          value={filters.sort}
          onChange={(v) => set({ sort: v as Filters['sort'] })}
        >
          {SORTS.map((s) => (
            <option key={s} value={s}>
              {t(`filters.sort.${s}`)}
            </option>
          ))}
        </Select>
      )}
      {active && (
        <button
          type="button"
          onClick={() => set({ genre: null, year: null, rating: null, sort: 'popularity' })}
          className="text-muted hover:text-text phone:shrink-0 min-h-11 rounded-lg px-3 text-sm"
        >
          {t('filters.clear')}
        </button>
      )}
    </div>
  );
}
