import type { ReactNode } from 'react';

/** The name of a button that is just an icon, under it while the pointer is on it. */
export function NameBelow({ name, children }: { name?: string; children: ReactNode }) {
  if (!name) return children;
  return (
    <span className="group/name relative inline-grid">
      {children}
      <span
        aria-hidden
        className="pointer-events-none absolute top-full left-1/2 z-10 mt-2 -translate-x-1/2 -translate-y-1 text-sm font-semibold whitespace-nowrap text-white opacity-0 transition-[opacity,translate] duration-200 [text-shadow:0_1px_6px_rgb(0_0_0/0.8)] group-hover/name:translate-y-0 group-hover/name:opacity-100 group-has-focus-visible/name:translate-y-0 group-has-focus-visible/name:opacity-100"
      >
        {name}
      </span>
    </span>
  );
}
