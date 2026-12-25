import { useEffect, useState, type RefObject } from 'react';

/** Seconds of video in hand from which other reading no longer slows it down. */
const PLENTY_SEC = 15;
/** Under this the video needs the connection to itself again. */
const SHORT_SEC = 5;
/** The same when what the others read is kept for the video too. */
const SHARED_PLENTY_SEC = 4;
const SHARED_SHORT_SEC = 1.5;
/** A heavy file never gets `PLENTY_SEC` ahead (the browser keeps only so many megabytes). */
const SETTLED_MS = 15_000;

/** Whether there is room on the connection for more than the video (`was`: a moment ago). */
export function hasRoom(p: {
  /** The server reads the file for both, so little in hand is enough to share the line. */
  shared?: boolean;
  /** Not playing yet. */
  starting?: boolean;
  was: boolean;
  /** Seconds of video already here, after the viewer. */
  ahead: number;
  /** Seconds left to the end. */
  left: number;
  /** How long it has been playing. */
  playingMs: number;
}): boolean {
  // Both begin at the same place, with the same bytes: the video loses nothing.
  if (p.shared && p.starting) return true;
  if (p.ahead >= (p.shared ? SHARED_PLENTY_SEC : PLENTY_SEC) || p.ahead >= p.left - 1) return true;
  if (p.ahead < (p.shared ? SHARED_SHORT_SEC : SHORT_SEC)) return false;
  return p.was || p.playingMs >= SETTLED_MS;
}

export function secondsAhead(el: HTMLVideoElement): number {
  const { buffered, currentTime: at } = el;
  for (let i = 0; i < buffered.length; i++)
    if (buffered.start(i) <= at + 0.5 && buffered.end(i) > at) return buffered.end(i) - at;
  return 0;
}

/**
 * For a video played straight from its address: is there room for reading other parts of it
 * (subtitle sync)? The server, which can't see this video, is told while there isn't, so what
 * it reads in the background makes way.
 */
export function useLineFree(
  video: RefObject<HTMLVideoElement | null>,
  src: string | null,
  serverUrl: string | null,
  /** The video comes by way of the server (`watchUrl`). */
  shared: boolean,
): boolean {
  const [freeFor, setFreeFor] = useState<string | null>(null);
  useEffect(() => {
    if (!src || !serverUrl) return;
    let was = false;
    let since = 0;
    let told = 0;
    const look = () => {
      const el = video.current;
      const now = Date.now();
      if (el && el.currentTime > 0 && !since) since = now;
      const room = Boolean(
        el &&
        (since || shared) &&
        hasRoom({
          shared,
          starting: !since,
          was,
          ahead: secondsAhead(el),
          left: el.duration - el.currentTime,
          playingMs: now - since,
        }),
      );
      if (room !== was) setFreeFor(room ? src : null);
      // Said again now and then while it lasts: the server forgets it by itself.
      if (room !== was || (!room && now - told > 3000)) {
        told = now;
        void fetch(`${serverUrl}/playback?low=${room ? 0 : 1}`, { method: 'POST' }).catch(() => {});
      }
      was = room;
    };
    look();
    const id = setInterval(look, 500);
    return () => {
      clearInterval(id);
      void fetch(`${serverUrl}/playback?low=0`, { method: 'POST' }).catch(() => {});
    };
  }, [video, src, serverUrl, shared]);
  return freeFor !== null && freeFor === src;
}
