import { useMemo } from 'react';
import { useChristmas, useSnow } from './christmas';

/** Same flakes every time (no Math.random while rendering). */
function flakes(count: number) {
  let seed = 7;
  const next = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  return Array.from({ length: count }, (_, i) => {
    // Three depths: most far away (small, faint, slow), a few close to the glass.
    const near = i % 9 === 0;
    const far = !near && i % 3 !== 0;
    return {
      left: next() * 100,
      size: near ? 7 + next() * 3 : far ? 2 + next() * 2 : 4 + next() * 2,
      duration: Math.round(near ? 8 + next() * 4 : far ? 18 + next() * 10 : 12 + next() * 7),
      delay: -Math.round(next() * 24),
      drift: (next() - 0.5) * (near ? 140 : 70),
      opacity: near ? 0.5 : far ? 0.3 + next() * 0.25 : 0.5 + next() * 0.25,
    };
  });
}

/** Snow drifting over the whole site: never in the way of a click, still for reduced motion. */
export function Snowfall() {
  const christmas = useChristmas();
  const [snow] = useSnow();
  const list = useMemo(() => flakes(18), []);
  if (!christmas || !snow) return null;
  return (
    <div
      aria-hidden
      className="cp-snowfall pointer-events-none fixed inset-0 z-30 overflow-hidden motion-reduce:hidden"
    >
      {list.map((f, i) => (
        <span
          key={i}
          className="cp-flake max-sm:[&:nth-child(n+25)]:hidden"
          style={
            {
              left: `${f.left}%`,
              width: f.size,
              height: f.size,
              opacity: f.opacity,
              animationDuration: `${f.duration}s`,
              animationDelay: `${f.delay}s`,
              // 24 steps a second, all in step: the screen is redrawn far less often.
              animationTimingFunction: `steps(${f.duration * 24})`,
              '--drift': `${f.drift}px`,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}
