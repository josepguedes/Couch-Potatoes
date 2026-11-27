export function Spinner({ className = 'size-6' }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={`inline-block animate-spin rounded-full border-2 border-current border-r-transparent ${className}`}
    />
  );
}

export function FullScreenSpinner({ label }: { label?: string }) {
  return (
    <div role="status" className="text-accent grid min-h-dvh place-items-center">
      <Spinner className="size-10" />
      {label && <span className="sr-only">{label}</span>}
    </div>
  );
}
