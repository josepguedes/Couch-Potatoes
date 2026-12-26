import { isPlayable, isUncachedDebrid, type RankedStream } from '@/features/player/ranking';

/** How fast the line is, and how long the film, to tell the files it can't keep up with. */
export type Line = { mbps: number; runtimeMin?: number | null };

/** Mbit/s a file asks of the line; 0 when its size or the film's length isn't known. */
export const weightOf = (s: RankedStream, runtimeMin?: number | null): number =>
  s.info.sizeGB && runtimeMin ? (s.info.sizeGB * 8 * 1024) / (runtimeMin * 60) : 0;

/** Each link opened may take a slot at the service it comes from. */
const MOST = 6;

/**
 * What the television can open by itself, best first: links to the file, starting with the one
 * playing here. One that failed on this device may play there: it is tried last, unless the viewer
 * said it is the wrong film (`banned`). A torrent is opened by this computer, at an address only it can reach.
 */
export function tvSources(
  ranked: RankedStream[],
  playing: string | null,
  banned: ReadonlySet<string> = new Set(),
  line?: Line,
): string[] {
  const links = ranked.filter(
    (s) =>
      s.kind === 'direct' &&
      s.href.startsWith('https:') &&
      !banned.has(s.href) &&
      !isUncachedDebrid(s, s.info),
  );
  // DTS and TrueHD are silent on Samsung and LG televisions: only when there is nothing else.
  const heavy = (s: RankedStream) =>
    Boolean(line) && weightOf(s, line?.runtimeMin) > line!.mbps * 0.8;
  const order = (s: RankedStream) =>
    !isPlayable(s) ? 4 : s.info.undecodableAudio ? 3 : heavy(s) ? 2 : s.href === playing ? 0 : 1;
  return links
    .sort(
      (a, b) =>
        order(a) - order(b) ||
        // Of those too heavy, the lightest goes first.
        (order(a) === 2 ? weightOf(a, line?.runtimeMin) - weightOf(b, line?.runtimeMin) : 0),
    )
    .slice(0, MOST)
    .map((s) => s.href);
}
