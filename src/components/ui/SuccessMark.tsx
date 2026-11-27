/** An animated tick for "done" screens: a ring that pings, a circle that pops, a check that draws. */
export function SuccessMark({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div role="status" className="flex flex-col items-center gap-4 py-2 text-center">
      <div className="relative grid size-20 place-items-center">
        <span
          className="absolute inset-0 rounded-full bg-emerald-400/30"
          style={{ animation: 'cp-ping 1.6s ease-out 0.4s infinite' }}
        />
        <span className="cp-pop grid size-16 place-items-center rounded-full bg-emerald-400/15 ring-2 ring-emerald-400/60">
          <svg
            viewBox="0 0 24 24"
            className="size-8 text-emerald-300"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden
          >
            <path className="cp-check" d="m5 12.5 4.5 4.5L19 7.5" />
          </svg>
        </span>
      </div>
      <p className="text-lg font-semibold">{title}</p>
      {children && <p className="text-muted text-sm">{children}</p>}
    </div>
  );
}
