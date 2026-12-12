import { useChristmas } from './christmas';
import { lightsTile, svgUrl } from './scene';

const LAYERS = [
  { className: 'cp-lights-a', image: svgUrl(lightsTile(0)) },
  { className: 'cp-lights-b', image: svgUrl(lightsTile(1)) },
];

/** A string of twinkling lights hanging under the top bar (it tucks away with the bar). */
export function ChristmasLights() {
  if (!useChristmas()) return null;
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-x-0 top-full h-[26px] overflow-hidden"
    >
      {LAYERS.map((l) => (
        <div
          key={l.className}
          className={`cp-lights ${l.className} absolute inset-0`}
          style={{ backgroundImage: l.image }}
        />
      ))}
    </div>
  );
}
