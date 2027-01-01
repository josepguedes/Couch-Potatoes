import { PotatoLogo } from '@/components/PotatoLogo';
import { useI18n } from '@/i18n/i18n';

/**
 * Animated Couch Potatoes logo, used while a page, title or stream is loading: the cool
 * potato floats over a soft glow and pushes its sunglasses up now and then, while a bar
 * fills and shimmers underneath like a video buffering.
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
  const box = size === 'sm' ? 'size-14' : size === 'lg' ? 'size-32' : 'size-24';
  const bar = size === 'sm' ? 'w-14' : size === 'lg' ? 'w-32' : 'w-24';
  return (
    <div role="status" className={`flex flex-col items-center gap-3 ${className}`}>
      <div className={`relative ${box}`} aria-hidden>
        <div className="cp-glow absolute -inset-[20%] rounded-full bg-[radial-gradient(closest-side,color-mix(in_srgb,var(--color-accent)_35%,transparent),transparent)]" />
        <PotatoLogo className="cp-potato absolute inset-0 size-full drop-shadow-lg" />
        <div className="cp-shadow absolute -bottom-1 left-1/2 h-1.5 w-1/2 -translate-x-1/2 rounded-full bg-black/40 blur-[2px]" />
      </div>
      <div aria-hidden className={`${bar} h-1 overflow-hidden rounded-full bg-white/10`}>
        <div className="cp-bar bg-accent h-full w-2/5 rounded-full" />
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
    <div className="phone:animate-[cp-late_.2s_.4s_both] grid place-items-center py-32">
      <LogoLoader label={label} />
    </div>
  );
}
