import { LogoLoader } from './LogoLoader';

export function Spinner({ className = 'size-6' }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={`inline-block animate-spin rounded-full border-2 border-current border-r-transparent ${className}`}
    />
  );
}

/** Whole-screen loader (auth / permission checks): the animated logo. */
export function FullScreenSpinner({ label }: { label?: string }) {
  return (
    <div className="grid min-h-dvh place-items-center">
      <LogoLoader size="lg" />
      {label && <span className="sr-only">{label}</span>}
    </div>
  );
}
