import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { NavIcon } from '@/components/NavIcons';
import { useI18n } from '@/i18n/i18n';
import { useTmdb } from '@/lib/tmdb/hooks';
import { tmdbImage } from '@/lib/tmdb/images';
import {
  detailsPath,
  kindOf,
  titleOf,
  yearOf,
  type MediaSummary,
  type Paged,
} from '@/lib/tmdb/types';

/** Header search (desktop): type and the best matches appear under the box; phones use the Search tab. */
export function SearchBox() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [text, setText] = useState('');
  const [debounced, setDebounced] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const input = useRef<HTMLInputElement>(null);
  const root = useRef<HTMLDivElement>(null);

  // One request per pause in typing.
  useEffect(() => {
    const id = setTimeout(() => setDebounced(text.trim()), 250);
    return () => clearTimeout(id);
  }, [text]);

  // "/" jumps to the search box (unless you're typing somewhere already).
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
      if ((e.target as HTMLElement | null)?.closest('input, textarea, select, [contenteditable]'))
        return;
      if (!input.current || input.current.offsetParent === null) return;
      e.preventDefault();
      input.current.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open]);

  const searching = debounced.length >= 2;
  const results = useTmdb<Paged<MediaSummary>>(searching ? 'search/multi' : null, {
    query: debounced,
  });
  const matches = (results.data?.results ?? [])
    .filter((m) => m.media_type !== 'person' && (m.poster_path || m.backdrop_path))
    .slice(0, 6);
  const showPanel = open && text.trim().length >= 2;

  // The search page has its own big box.
  if (pathname === '/search') return null;

  const close = () => {
    setOpen(false);
    setActive(-1);
    setText('');
    setDebounced('');
    input.current?.blur();
  };
  const goSearch = () => {
    const q = text.trim();
    navigate(q ? `/search?q=${encodeURIComponent(q)}` : '/search');
    close();
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const pick = matches[active];
    if (pick) {
      navigate(detailsPath(kindOf(pick, 'movie'), pick.id));
      close();
    } else goSearch();
  };
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') return close();
    if (!matches.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((i) => (i + 1) % matches.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => (i <= 0 ? matches.length - 1 : i - 1));
    }
  };

  return (
    <div ref={root} className="relative hidden md:block">
      <form
        role="search"
        onSubmit={submit}
        className="border-border bg-surface focus-within:border-accent flex h-10 w-56 items-center gap-2 rounded-full border px-3 transition-[width] focus-within:w-80"
      >
        <NavIcon name="search" className="text-muted size-4 shrink-0" />
        <input
          ref={input}
          type="search"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setActive(-1);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          placeholder={t('search.short')}
          aria-label={t('nav.search')}
          aria-expanded={showPanel}
          aria-controls="search-suggestions"
          maxLength={100}
          className="text-text placeholder:text-muted/70 min-w-0 flex-1 bg-transparent text-sm focus:outline-none [&::-webkit-search-cancel-button]:hidden"
        />
        {!text && (
          <kbd className="text-muted hidden rounded border border-white/15 px-1.5 text-[10px] font-semibold lg:block">
            /
          </kbd>
        )}
      </form>

      {showPanel && (
        <div
          id="search-suggestions"
          className="border-border bg-surface absolute right-0 mt-2 w-[26rem] animate-[cp-appear_.15s_ease-out] overflow-hidden rounded-2xl border shadow-2xl shadow-black/60"
        >
          {results.isPending && searching ? (
            <p className="text-muted p-4 text-sm">{t('common.loading')}</p>
          ) : matches.length === 0 ? (
            <p className="text-muted p-4 text-sm">{t('search.noResults', { q: debounced })}</p>
          ) : (
            <ul className="p-1.5">
              {matches.map((m, i) => {
                const kind = kindOf(m, 'movie');
                const img = tmdbImage(m.poster_path, 'w185');
                return (
                  <li key={`${kind}-${m.id}`}>
                    <button
                      type="button"
                      onMouseEnter={() => setActive(i)}
                      onClick={() => {
                        navigate(detailsPath(kind, m.id));
                        close();
                      }}
                      className={`flex w-full items-center gap-3 rounded-xl p-2 text-left ${
                        active === i ? 'bg-surface-2' : ''
                      }`}
                    >
                      {img ? (
                        <img
                          src={img}
                          alt=""
                          className="h-14 w-10 shrink-0 rounded-md object-cover"
                        />
                      ) : (
                        <span className="bg-surface-2 h-14 w-10 shrink-0 rounded-md" />
                      )}
                      <span className="min-w-0 leading-tight">
                        <span className="line-clamp-1 text-sm font-semibold">{titleOf(m)}</span>
                        <span className="text-muted mt-0.5 block text-xs">
                          {[
                            t(kind === 'movie' ? 'catalogue.movie' : 'catalogue.series'),
                            yearOf(m),
                            m.vote_average > 0 ? `★ ${m.vote_average.toFixed(1)}` : '',
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <button
            type="button"
            onClick={goSearch}
            className="border-border text-accent hover:bg-surface-2 w-full border-t px-4 py-3 text-left text-sm font-semibold"
          >
            {t('search.seeAll', { q: text.trim() })} →
          </button>
        </div>
      )}
    </div>
  );
}
