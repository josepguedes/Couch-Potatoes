import { useId, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { NavIcon, type NavIconName } from '@/components/NavIcons';

/**
 * A titled group of rows on the home page (Movies, Series & anime…): a heading with a short
 * line under it and a link to the full section, then its rows.
 */
export function HomeSection({
  title,
  hint,
  href,
  seeAll,
  icon,
  children,
}: {
  title: string;
  hint?: string;
  href?: string;
  seeAll?: string;
  icon?: NavIconName;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-6">
      <header className="flex items-end justify-between gap-4">
        <div className="flex items-center gap-3">
          {icon && (
            <span
              aria-hidden
              className="bg-accent/15 text-accent ring-accent/25 phone:max-md:hidden grid size-11 shrink-0 place-items-center rounded-2xl ring-1"
            >
              <NavIcon name={icon} className="size-6" />
            </span>
          )}
          <div className="min-w-0">
            <h2 id={id} className="phone:max-md:text-2xl text-3xl font-black tracking-tight">
              {title}
            </h2>
            {hint && (
              <p className="text-muted phone:max-md:hidden mt-0.5 line-clamp-1 text-sm">{hint}</p>
            )}
          </div>
        </div>
        {href && seeAll && (
          <Link
            to={href}
            className="bg-surface hover:bg-surface-2 shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition-colors"
          >
            {seeAll} →
          </Link>
        )}
      </header>
      {children}
    </section>
  );
}
