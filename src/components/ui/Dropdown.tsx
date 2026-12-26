import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Icon } from '@/features/player/icons';

type Option = { id: string; label: string };

/** A choice from a list, in the app's own look instead of the system's grey one. */
export function Dropdown({
  label,
  value,
  options,
  onPick,
  on = false,
  align = 'right',
}: {
  label: string;
  value: string;
  options: readonly Option[];
  onPick: (id: string) => void;
  /** It is narrowing the page down: shown lit. */
  on?: boolean;
  align?: 'left' | 'right';
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  // Nothing chosen: it says what it is for.
  const shown = (value && options.find((o) => o.id === value)?.label) || label;

  useEffect(() => {
    if (!open) return;
    // Opened on what is chosen, ready for the arrows.
    const items = list.current?.querySelectorAll('button');
    const at = [...(items ?? [])].find((b) => b.getAttribute('aria-selected') === 'true');
    (at ?? items?.[0])?.focus({ preventScroll: true });
    if (at && list.current) list.current.scrollTop = at.offsetTop - 80;
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open]);

  const close = () => {
    setOpen(false);
    button.current?.focus();
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (!open) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      return close();
    }
    if (e.key === 'Tab') return setOpen(false);
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const items = [...(list.current?.querySelectorAll('button') ?? [])];
    const at = items.indexOf(document.activeElement as HTMLButtonElement);
    items[(at + step + items.length) % items.length]?.focus();
  };

  return (
    <div ref={root} className="relative" onKeyDown={onKeyDown}>
      <button
        ref={button}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={shown === label ? label : `${label}: ${shown}`}
        onClick={() => setOpen((v) => !v)}
        className={`flex h-10 max-w-72 items-center gap-1.5 rounded-full pr-2.5 pl-4 text-sm font-semibold whitespace-nowrap transition-colors duration-200 ${
          on || open
            ? 'bg-text/20 text-text'
            : 'bg-text/[0.08] text-text/85 hover:bg-text/15 hover:text-text'
        }`}
      >
        <span className="truncate">{shown}</span>
        <Icon
          name="chevron"
          className={`size-4.5 shrink-0 opacity-60 transition-transform duration-200 ${open ? '-rotate-90' : 'rotate-90'}`}
        />
      </button>
      {open && (
        <ul
          ref={list}
          role="listbox"
          aria-label={label}
          className={`cp-glass phone:max-sm:fixed phone:max-sm:inset-x-3 phone:max-sm:top-auto phone:max-sm:bottom-[calc(4.5rem+env(safe-area-inset-bottom))] phone:max-sm:z-50 phone:max-sm:w-auto phone:max-sm:max-w-none absolute top-full z-30 mt-2 max-h-80 w-max max-w-80 min-w-52 animate-[cp-appear_.18s_ease-out] overflow-y-auto rounded-2xl p-1.5 ${
            align === 'left' ? 'left-0' : 'right-0'
          }`}
        >
          {options.map((o) => (
            <li key={o.id} role="presentation">
              <button
                type="button"
                role="option"
                aria-selected={o.id === value}
                onClick={() => {
                  onPick(o.id);
                  close();
                }}
                className={`focus-visible:bg-text/10 hover:bg-text/10 flex h-10 w-full items-center justify-between gap-6 rounded-xl px-3 text-left text-sm focus-visible:outline-none ${
                  o.id === value ? 'text-text font-semibold' : 'text-text/70'
                }`}
              >
                <span className="truncate">{o.label}</span>
                {o.id === value && <Icon name="check" className="text-accent size-4 shrink-0" />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
