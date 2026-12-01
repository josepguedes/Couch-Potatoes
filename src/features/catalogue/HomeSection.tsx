import { useId, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

/**
 * A titled group of rows on the home page (Movies, Series & anime…): a heading with a short
 * line under it and a link to the full section, then its rows.
 */
export function HomeSection({
  title,
  hint,
  href,
  seeAll,
  children,
}: {
  title: string;
  hint?: string;
  href?: string;
  seeAll?: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-6">
      <header className="border-border flex items-end justify-between gap-4 border-t pt-8">
        <div className="flex items-stretch gap-3">
          <span aria-hidden className="bg-accent w-1 rounded-full" />
          <div>
            <h2 id={id} className="text-2xl font-extrabold tracking-tight sm:text-3xl">
              {title}
            </h2>
            {hint && <p className="text-muted mt-0.5 text-sm">{hint}</p>}
          </div>
        </div>
        {href && seeAll && (
          <Link
            to={href}
            className="border-border hover:border-accent hover:text-accent shrink-0 rounded-full border px-4 py-2 text-sm font-semibold transition-colors"
          >
            {seeAll} →
          </Link>
        )}
      </header>
      {children}
    </section>
  );
}
