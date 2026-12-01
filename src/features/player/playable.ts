import { isUncachedDebrid, parseStreamInfo, type Candidate } from './ranking';

/**
 * Can anything in this list actually be played? A direct link counts (unless it is a debrid
 * file that isn't cached yet, which would start a download); a torrent counts when there is a
 * streaming server to play it. Links that only open another site don't.
 */
export function hasPlayableSource(streams: Candidate[], serverAvailable: boolean): boolean {
  return streams.some((s) => {
    if (s.kind === 'torrent') return serverAvailable && Boolean(s.torrent);
    if (s.kind !== 'direct') return false;
    return !isUncachedDebrid(s, parseStreamInfo(s));
  });
}
