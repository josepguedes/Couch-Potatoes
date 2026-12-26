import { ICONS, type IconName } from './iconPaths';

export type { IconName };

export function Icon({ name, className = 'size-6' }: { name: IconName; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden className={className}>
      <path d={ICONS[name]} />
    </svg>
  );
}
