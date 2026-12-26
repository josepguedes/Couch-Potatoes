import { isPlayable, isUncachedDebrid, type RankedStream } from '@/features/player/ranking';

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
): string[] {
  const links = ranked.filter(
    (s) =>
      s.kind === 'direct' &&
      s.href.startsWith('https:') &&
      !banned.has(s.href) &&
      !isUncachedDebrid(s, s.info),
  );
  // DTS and TrueHD are silent on Samsung and LG televisions: only when there is nothing else.
  const order = (s: RankedStream) =>
    !isPlayable(s) ? 3 : s.info.undecodableAudio ? 2 : s.href === playing ? 0 : 1;
  return links
    .sort((a, b) => order(a) - order(b))
    .slice(0, MOST)
    .map((s) => s.href);
}
