/**
 * Alternative player: an embedded third-party player (VidAPI) used when none of the
 * addon sources works, or when its own subtitles are missing. It plays inside an iframe
 * we don't control, so it is only ever opened on request, never automatically.
 * Docs: https://vidapi.ru/api
 */
import type { MediaKind } from '@/lib/tmdb/types';

export const ALT_PLAYER_HOST = 'https://vaplayer.ru';

export type AltPlayerRequest = {
  kind: MediaKind;
  tmdbId: number;
  season?: number;
  episode?: number;
  /** Subtitle language the player searches for by itself (ISO 639-1, e.g. "pt"). */
  lang?: string;
  /** Seconds to start from. */
  startAt?: number;
};

export function altPlayerUrl(r: AltPlayerRequest): string {
  const path =
    r.kind === 'tv'
      ? `/embed/tv/${r.tmdbId}/${r.season ?? 1}/${r.episode ?? 1}`
      : `/embed/movie/${r.tmdbId}`;
  const params = new URLSearchParams({ autoplay: '1' });
  if (r.lang) params.set('ds_lang', r.lang);
  if (r.startAt && r.startAt > 5) params.set('startAt', String(Math.floor(r.startAt)));
  return `${ALT_PLAYER_HOST}${path}?${params}`;
}

// ─── Playback clock ───────────────────────────────────────────────────────────
// The embedded player can't be read directly, but it posts its position to the page: on
// play/pause/seek and about every 5 s while playing. Between messages we count the time
// ourselves, so our own subtitles can be drawn over it.

export type AltTick = { status: string; progress: number; duration: number };
export type AltClock = { time: number; at: number; playing: boolean };

/** `{ type: 'PLAYER_EVENT', data: { player_status, player_progress, player_duration } }` */
export function parseAltEvent(message: unknown): AltTick | null {
  const m = message as { type?: unknown; data?: Record<string, unknown> } | null;
  if (!m || m.type !== 'PLAYER_EVENT' || !m.data) return null;
  const progress = Number(m.data.player_progress);
  const duration = Number(m.data.player_duration);
  if (!Number.isFinite(progress) || progress < 0) return null;
  return {
    status: String(m.data.player_status ?? ''),
    progress,
    duration: Number.isFinite(duration) ? duration : 0,
  };
}

/** Clock after a message at time `now` (ms). A seek keeps whatever it was doing. */
export function advanceClock(prev: AltClock | null, tick: AltTick, now: number): AltClock {
  const playing =
    tick.status === 'playing'
      ? true
      : tick.status === 'paused' || tick.status === 'completed'
        ? false
        : (prev?.playing ?? false);
  return { time: tick.progress, at: now, playing };
}

/** Where the video is at `now` (ms). */
export const clockTime = (c: AltClock, now: number): number =>
  c.playing ? c.time + (now - c.at) / 1000 : c.time;
