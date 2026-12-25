import { useLayoutEffect, useRef, useState } from 'react';

/** Two or three choices side by side, of which one is on: the light slides to it. */
export function Segments<T extends string>({
  label,
  options,
  value,
  onPick,
}: {
  label: string;
  options: readonly { id: T; label: string }[];
  value: T;
  onPick: (id: T) => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<{ left: number; width: number }>();
  useLayoutEffect(() => {
    const look = () => {
      const on = root.current?.querySelector<HTMLElement>('[aria-selected=true]');
      if (on) setAt({ left: on.offsetLeft, width: on.offsetWidth });
    };
    look();
    const watch = new ResizeObserver(look);
    if (root.current) watch.observe(root.current);
    return () => watch.disconnect();
  }, [value, options.length]);

  return (
    <div
      ref={root}
      role="tablist"
      aria-label={label}
      className="bg-text/[0.07] relative flex items-center rounded-full p-1"
    >
      {at && (
        <span
          aria-hidden
          style={{ width: at.width, transform: `translateX(${at.left}px)` }}
          className="bg-text/15 absolute inset-y-1 left-0 rounded-full transition-[transform,width] duration-350 ease-[cubic-bezier(.22,1,.36,1)]"
        />
      )}
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="tab"
          aria-selected={o.id === value}
          onClick={() => onPick(o.id)}
          className={`relative h-8 rounded-full px-4 text-sm font-semibold whitespace-nowrap transition-colors duration-200 ${
            o.id === value ? 'text-text' : 'text-muted hover:text-text'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
