import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useNavigate } from 'react-router-dom';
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

/** Search on a computer: the field that stays at the top, "/" or Ctrl+K open it over any page. */
export function PcSearch() {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      const slash = e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey;
      const ctrlK = e.key.toLowerCase() === 'k' && (e.ctrlKey || e.metaKey);
      if (!slash && !ctrlK) return;
      // Not over a video, another dialog, or while typing somewhere.
      if (document.documentElement.classList.contains('cp-playing')) return;
      if (document.querySelector('dialog[open]')) return;
      if ((e.target as HTMLElement | null)?.closest?.('input, textarea, select')) return;
      e.preventDefault();
      setOpen(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t('nav.search')}
        className="cp-glass cp-glass-light bg-bg/30! text-text/85 hover:text-text fixed top-5 left-1/2 z-30 hidden h-10 w-72 -translate-x-1/2 items-center gap-2.5 rounded-full px-4 text-left text-sm font-medium transition-colors duration-200 [text-shadow:0_1px_4px_rgb(0_0_0/0.6)] md:flex"
      >
        <NavIcon name="search" className="size-4.5 shrink-0" />
        <span className="min-w-0 flex-1 truncate">{t('nav.search')}</span>
        <kbd className="text-text/60 font-sans text-xs font-semibold">Ctrl K</kbd>
      </button>
      {open && <SearchPanel onClose={() => setOpen(false)} />}
    </>
  );
}

function SearchPanel({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const dialog = useRef<HTMLDialogElement>(null);
  const [text, setText] = useState('');
  const [asked, setAsked] = useState('');
  const [active, setActive] = useState(-1);

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);
  // One request per pause in typing.
  useEffect(() => {
    const id = setTimeout(() => setAsked(text.trim()), 250);
    return () => clearTimeout(id);
  }, [text]);

  const searching = asked.length >= 2;
  const found = useTmdb<Paged<MediaSummary>>(searching ? 'search/multi' : 'trending/all/week', {
    ...(searching ? { query: asked } : {}),
  });
  const matches = (found.data?.results ?? [])
    .filter((m) => m.media_type !== 'person' && (m.poster_path || m.backdrop_path))
    .slice(0, searching ? 6 : 5);

  const go = (to: string) => {
    onClose();
    navigate(to);
  };
  const seeAll = () => go(text.trim() ? `/search?q=${encodeURIComponent(text.trim())}` : '/search');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const pick = matches[active];
    if (pick) go(detailsPath(kindOf(pick, 'movie'), pick.id));
    else seeAll();
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!step || !matches.length) return;
    e.preventDefault();
    setActive((i) => (i < 0 && step < 0 ? matches.length - 1 : (i + step) % matches.length));
  };

  return (
    <dialog
      ref={dialog}
      aria-label={t('nav.search')}
      onClose={onClose}
      onClick={(e) => e.target === dialog.current && onClose()}
      className="cp-glass cp-glass-clear text-text backdrop:bg-bg/35 mx-auto mt-[12vh] mb-auto w-[min(42rem,calc(100%-2rem))] animate-[cp-drop_.28s_cubic-bezier(.22,1,.36,1)] overflow-hidden rounded-3xl p-0 backdrop:animate-[cp-glow-in_.25s_ease-out] backdrop:backdrop-blur-sm"
    >
      <form role="search" onSubmit={submit} className="flex items-center gap-4 px-6">
        <NavIcon name="search" className="text-text/70 size-6 shrink-0" />
        <input
          type="search"
          autoFocus
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setActive(-1);
          }}
          onKeyDown={onKeyDown}
          placeholder={t('search.placeholder')}
          aria-label={t('nav.search')}
          maxLength={100}
          className="placeholder:text-text/60 h-18 min-w-0 flex-1 bg-transparent text-xl font-medium tracking-tight focus:outline-none [&::-webkit-search-cancel-button]:hidden"
        />
        <kbd className="bg-text/10 text-text/70 rounded-md px-2 py-1 font-sans text-xs font-semibold">
          Esc
        </kbd>
      </form>
      <div className="border-text/10 max-h-[60vh] overflow-y-auto border-t p-2.5">
        {!searching && (
          <p className="text-text/70 px-3 pt-2 pb-1.5 text-sm font-medium">
            {t('search.trending')}
          </p>
        )}
        {searching && !found.isPending && matches.length === 0 && (
          <p className="text-text/70 px-3 py-6">{t('search.noResults', { q: asked })}</p>
        )}
        <ul className={found.isPending ? 'min-h-40' : ''}>
          {matches.map((m, i) => {
            const kind = kindOf(m, 'movie');
            const img = tmdbImage(m.backdrop_path ?? m.poster_path, 'w300');
            return (
              <li key={`${kind}-${m.id}`}>
                <button
                  type="button"
                  onMouseMove={() => setActive(i)}
                  onClick={() => go(detailsPath(kind, m.id))}
                  className={`flex w-full items-center gap-4 rounded-2xl p-2 text-left transition-colors duration-150 ${
                    active === i ? 'bg-text/10' : ''
                  }`}
                >
                  <img
                    src={img}
                    alt=""
                    className="bg-surface-2 aspect-video w-28 shrink-0 rounded-lg object-cover"
                  />
                  <span className="min-w-0">
                    <span className="line-clamp-1 font-semibold">{titleOf(m)}</span>
                    <span className="text-text/70 mt-0.5 block text-sm tabular-nums">
                      {[
                        t(kind === 'movie' ? 'catalogue.movie' : 'catalogue.series'),
                        yearOf(m),
                        m.vote_average > 0 && `★ ${m.vote_average.toFixed(1)}`,
                      ]
                        .filter(Boolean)
                        .join('\u2002·\u2002')}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        {text.trim().length >= 2 && (
          <button
            type="button"
            onClick={seeAll}
            className="hover:bg-text/10 mt-1 w-full rounded-2xl px-3 py-3.5 text-left text-sm font-semibold transition-colors"
          >
            {t('search.seeAll', { q: text.trim() })}
          </button>
        )}
      </div>
    </dialog>
  );
}
