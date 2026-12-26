import { NAV_PATHS } from './navPaths';

export type NavIconName = keyof typeof NAV_PATHS;

export function NavIcon({ name, className = 'size-5' }: { name: NavIconName; className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d={NAV_PATHS[name]} />
    </svg>
  );
}
