import { useEffect, useRef, useState } from 'react';
import { Icon } from '@/features/player/icons';
import { useI18n } from '@/i18n/i18n';
import type { SeasonSummary } from '@/lib/tmdb/types';
import { useSeasonName } from './seasonNames';

/** Up to this many seasons fit side by side, one click away. */
const TABS_MAX = 6;

/** Choosing the season on a series' page: buttons for a few, a list for many. */
export function SeasonPicker({
  seasons,
  selected,
  onPick,
}: {
  seasons: SeasonSummary[];
  selected: number | null;
  onPick: (season: number) => void;
}) {
  const { t } = useI18n();
  const nameOf = useSeasonName();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const current = seasons.find((s) => s.season_number === selected);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (seasons.length < 2) return null;

  if (seasons.length <= TABS_MAX) {
    return (
      <div
        role="tablist"
        aria-label={t('details.season')}
        className="flex max-w-full [scrollbar-width:none] gap-1 overflow-x-auto rounded-full bg-white/[0.06] p-1"
      >
        {seasons.map((s) => (
          <button
            key={s.id}
            type="button"
            role="tab"
            aria-selected={s.season_number === selected}
            onClick={() => onPick(s.season_number)}
            className={`h-9 shrink-0 rounded-full px-4 text-sm font-semibold transition-colors duration-200 ${
              s.season_number === selected
                ? 'bg-text text-bg'
                : 'text-muted hover:bg-white/10 hover:text-white'
            }`}
          >
            {nameOf(s)}
          </button>
        ))}
      </div>
    );
  }

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex h-11 items-center gap-3 rounded-full bg-white/10 pr-4 pl-5 text-sm font-semibold transition-colors hover:bg-white/15"
      >
        {current ? nameOf(current) : t('details.season')}
        <Icon
          name="chevron"
          className={`size-5 transition-transform duration-200 ${open ? '-rotate-90' : 'rotate-90'}`}
        />
      </button>
      {open && (
        <ul
          role="listbox"
          aria-label={t('details.season')}
          className="bg-surface-2 absolute top-full left-0 z-20 mt-2 max-h-80 w-72 animate-[cp-appear_.18s_ease-out] overflow-y-auto rounded-2xl p-1.5 shadow-2xl ring-1 shadow-black/60 ring-white/10"
        >
          {seasons.map((s) => (
            <li key={s.id}>
              <button
                type="button"
                role="option"
                aria-selected={s.season_number === selected}
                onClick={() => {
                  onPick(s.season_number);
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition-colors hover:bg-white/10 ${
                  s.season_number === selected ? 'font-bold text-white' : 'text-white/75'
                }`}
              >
                {nameOf(s)}
                <span className="text-muted text-xs font-normal">
                  {t('details.episodeCount', { n: s.episode_count })}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
