import { useMemo } from 'react';
import { useChristmas, useSnow } from './christmas';

/** Same flakes every time (no Math.random while rendering). */
function flakes(count: number) {
  let seed = 7;
  const next = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  return Array.from({ length: count }, () => ({
    left: next() * 100,
    size: 3 + next() * 5,
    duration: 9 + next() * 11,
    delay: -next() * 20,
    drift: (next() - 0.5) * 80,
    opacity: 0.45 + next() * 0.5,
  }));
}

/** Snow drifting over the whole site: never in the way of a click, still for reduced motion. */
export function Snowfall() {
  const christmas = useChristmas();
  const [snow] = useSnow();
  const list = useMemo(() => flakes(44), []);
  if (!christmas || !snow) return null;
  return (
    <div
      aria-hidden
      className="cp-snowfall pointer-events-none fixed inset-0 z-30 overflow-hidden motion-reduce:hidden"
    >
      {list.map((f, i) => (
        <span
          key={i}
          className="cp-flake max-sm:[&:nth-child(n+23)]:hidden"
          style={
            {
              left: `${f.left}%`,
              width: f.size,
              height: f.size,
              opacity: f.opacity,
              animationDuration: `${f.duration}s`,
              animationDelay: `${f.delay}s`,
              '--drift': `${f.drift}px`,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}
