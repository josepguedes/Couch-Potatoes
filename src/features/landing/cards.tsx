import type { ReactNode } from 'react';

/** Rounded tinted square for an icon or emoji. */
export function IconBadge({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={`from-accent/25 to-accent/5 ring-accent/30 grid size-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br text-2xl ring-1 ${className}`}
    >
      {children}
    </span>
  );
}

/** The one card every info box is made from: soft gradient, a thin highlight on top, lift on hover. */
export function Card({
  children,
  className = '',
  highlight = false,
  id,
}: {
  children: ReactNode;
  className?: string;
  highlight?: boolean;
  id?: string;
}) {
  return (
    <article
      id={id}
      className={`cp-tile app:rounded-[2rem] relative flex flex-col gap-4 overflow-hidden rounded-3xl border bg-gradient-to-b p-6 sm:p-7 ${
        highlight
          ? 'border-accent/50 from-accent/10 to-surface'
          : 'border-border from-surface to-surface/50 app:border-white/8 app:from-surface/70 app:to-surface/70'
      } ${className}`}
    >
      <span
        aria-hidden
        className="absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-white/20 to-transparent"
      />
      {children}
    </article>
  );
}

const CHECK = (
  <svg viewBox="0 0 20 20" className="size-3" fill="none" stroke="currentColor" strokeWidth="3">
    <path d="m4.5 10.5 3.5 3.5 7.5-8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
const CROSS = (
  <svg viewBox="0 0 20 20" className="size-3" fill="none" stroke="currentColor" strokeWidth="3">
    <path d="m5.5 5.5 9 9m0-9-9 9" strokeLinecap="round" />
  </svg>
);

/** A list where each line has a round tick (or a cross, for "what we do not do"). */
export function CheckList({ items, tone = 'yes' }: { items: string[]; tone?: 'yes' | 'no' }) {
  return (
    <ul className="flex flex-col gap-3">
      {items.map((text, i) => (
        <li key={i} className="flex gap-3 text-sm leading-relaxed">
          <span
            aria-hidden
            className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-full ${
              tone === 'yes' ? 'bg-accent/15 text-accent' : 'bg-danger/15 text-danger'
            }`}
          >
            {tone === 'yes' ? CHECK : CROSS}
          </span>
          <span className="text-text/80">{text}</span>
        </li>
      ))}
    </ul>
  );
}

/** A note set apart from the text: blue-ish for information, amber for a warning. */
export function Callout({
  title,
  children,
  tone = 'info',
}: {
  title?: string;
  children: ReactNode;
  tone?: 'info' | 'warn';
}) {
  const warn = tone === 'warn';
  return (
    <aside
      className={`flex gap-4 rounded-2xl border p-5 ${
        warn
          ? 'border-accent/40 bg-accent/10'
          : 'app:border-white/8 app:bg-white/5 border-[#5b9cf5]/35 bg-[#5b9cf5]/10'
      }`}
    >
      <span
        aria-hidden
        className={`grid size-9 shrink-0 place-items-center rounded-full text-lg font-bold ${
          warn
            ? 'bg-accent/20 text-accent'
            : 'app:bg-white/12 app:text-text bg-[#5b9cf5]/20 text-[#8ab8ff]'
        }`}
      >
        {warn ? '!' : 'i'}
      </span>
      <div className="min-w-0">
        {title && <p className="font-bold">{title}</p>}
        <div className="text-text/80 mt-1 text-sm leading-relaxed">{children}</div>
      </div>
    </aside>
  );
}

/** Numbered steps joined by a line. */
export function Steps({ items }: { items: string[] }) {
  return (
    <ol className="flex flex-col">
      {items.map((text, i) => (
        <li key={i} className="relative flex gap-4 pb-5 last:pb-0">
          {i < items.length - 1 && (
            <span aria-hidden className="bg-border absolute top-8 bottom-0 left-4 w-px" />
          )}
          <span className="bg-surface-2 text-accent ring-border relative grid size-8 shrink-0 place-items-center rounded-full text-sm font-extrabold ring-1">
            {i + 1}
          </span>
          <span className="text-text/80 pt-1 text-sm leading-relaxed">{text}</span>
        </li>
      ))}
    </ol>
  );
}

/** A small label such as a system requirement. */
export function Chip({ children }: { children: ReactNode }) {
  return (
    <span className="border-border bg-bg/50 text-muted w-fit rounded-full border px-3 py-1 text-xs font-semibold">
      {children}
    </span>
  );
}
