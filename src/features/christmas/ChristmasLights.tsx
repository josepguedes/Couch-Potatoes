import { useChristmas } from './christmas';

/** A string of twinkling lights hanging under the top bar (it tucks away with the bar). */
export function ChristmasLights() {
  if (!useChristmas()) return null;
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-x-0 top-full h-5 overflow-hidden"
    >
      <div className="absolute inset-x-0 top-0 h-px bg-white/10" />
      <div className="cp-lights cp-lights-a absolute inset-0" />
      <div className="cp-lights cp-lights-b absolute inset-0" />
    </div>
  );
}
