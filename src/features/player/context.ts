import { createContext, useContext } from 'react';
import type { MediaKind, SeasonSummary } from '@/lib/tmdb/types';

export type PlayRequest = {
  tmdbId: number;
  kind: MediaKind;
  imdbId: string;
  title: string;
  backdrop?: string | null;
  runtimeMin?: number | null;
  /** Series only. */
  seasons?: SeasonSummary[];
  season?: number;
  episode?: number;
  /** TMDB's original_language ("en", "ja"…): the audio track to play. */
  originalLanguage?: string;
  /** Movies: nothing plays before this day (see ReleaseGate). */
  releaseDate?: string;
  status?: string;
  /** The title's names and year: to find the id Stremio uses when no source turns up. */
  names?: string[];
  year?: number | null;
  /** Seconds to resume from. */
  startAt?: number;
};

export type PlayerApi = { play: (req: PlayRequest) => void; close: () => void };

export const PlayerContext = createContext<PlayerApi | null>(null);

export function usePlayer(): PlayerApi {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error('usePlayer must be used inside <PlayerProvider>');
  return ctx;
}
