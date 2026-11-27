import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useI18n } from '@/i18n/i18n';

const SearchIcon = ({ className = 'size-5' }: { className?: string }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    className={className}
    aria-hidden
  >
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </svg>
);

/** Header search: a box on desktop, an icon (opens the search page) on small screens. */
export function SearchBox() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [text, setText] = useState('');
  const input = useRef<HTMLInputElement>(null);

  // "/" jumps to the search box (unless you're typing somewhere already).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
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

  // The search page has its own big box.
  if (pathname === '/search') return null;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const q = text.trim();
    navigate(q ? `/search?q=${encodeURIComponent(q)}` : '/search');
    setText('');
  };

  return (
    <>
      <form
        role="search"
        onSubmit={submit}
        className="border-border bg-surface focus-within:border-accent hidden h-10 w-56 items-center gap-2 rounded-full border px-3 transition-[width] focus-within:w-72 md:flex"
      >
        <SearchIcon className="text-muted size-4 shrink-0" />
        <input
          ref={input}
          type="search"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={t('search.short')}
          aria-label={t('nav.search')}
          maxLength={100}
          className="text-text placeholder:text-muted/70 min-w-0 flex-1 bg-transparent text-sm focus:outline-none"
        />
      </form>
      <Link
        to="/search"
        aria-label={t('nav.search')}
        title={t('nav.search')}
        className="text-muted hover:bg-surface hover:text-text grid size-10 place-items-center rounded-full md:hidden"
      >
        <SearchIcon />
      </Link>
    </>
  );
}
