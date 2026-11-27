import { PotatoLogo } from '@/components/PotatoLogo';
import { useI18n } from '@/i18n/i18n';

/**
 * Animated Couch Potatoes logo, used while a page, title or stream is loading.
 * The potato bounces on a spinning golden ring, blinks now and then and sways its sprout.
 */
export function LogoLoader({
  size = 'md',
  label,
  className = '',
}: {
  size?: 'sm' | 'md' | 'lg';
  /** Shown under the logo (and read by screen readers). */
  label?: string | null;
  className?: string;
}) {
  const { t } = useI18n();
  const box = size === 'sm' ? 'size-12' : size === 'lg' ? 'size-28' : 'size-20';
  return (
    <div role="status" className={`flex flex-col items-center gap-4 ${className}`}>
      <div className={`relative ${box}`} aria-hidden>
        {/* Spinning ring */}
        <svg viewBox="0 0 100 100" className="cp-ring absolute inset-0 size-full">
          <defs>
            <linearGradient id="cp-ring-grad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="var(--color-accent-strong)" />
              <stop offset="100%" stopColor="var(--color-accent)" stopOpacity="0" />
            </linearGradient>
          </defs>
          <circle
            cx="50"
            cy="50"
            r="45"
            fill="none"
            stroke="url(#cp-ring-grad)"
            strokeWidth="5"
            strokeLinecap="round"
            strokeDasharray="200 100"
          />
        </svg>
        {/* Glow */}
        <div className="cp-glow bg-accent/25 absolute inset-[18%] rounded-full blur-xl" />
        {/* The mascot (the same drawing as the favicon) */}
        <PotatoLogo className="cp-potato absolute inset-[14%] size-[72%]" />
        {/* Shadow under the bounce */}
        <div className="cp-shadow absolute -bottom-2 left-1/2 h-1.5 w-1/2 -translate-x-1/2 rounded-full bg-black/40 blur-[2px]" />
      </div>
      {label ? (
        <p className="cp-label text-sm text-white/80">{label}</p>
      ) : (
        <span className="sr-only">{t('common.loading')}</span>
      )}
    </div>
  );
}

/**
 * Small bouncing potato (no ring): the placeholder inside posters, photos and stills
 * while their image loads.
 */
export function MiniPotato({ className = 'size-8' }: { className?: string }) {
  return <PotatoLogo className={`cp-potato opacity-70 ${className}`} />;
}

/** Page-level loader: the logo centred in the content area. */
export function PageLoader({ label }: { label?: string }) {
  return (
    <div className="grid place-items-center py-32">
      <LogoLoader label={label} />
    </div>
  );
}
