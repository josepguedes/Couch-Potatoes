import type { MediaType, WatchlistItem, WatchProgress } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';

// ─── Watchlist ("A minha lista") ──────────────────────────────────────────────

export async function fetchMyWatchlist(viewerId: string): Promise<WatchlistItem[]> {
  const { data, error } = await supabase
    .from('watchlist')
    .select('*')
    .eq('viewer_id', viewerId)
    .order('added_at', { ascending: false });
  if (error) throw error;
  return data;
}

export async function addToWatchlist(
  viewerId: string,
  tmdbId: number,
  mediaType: MediaType,
): Promise<void> {
  const { error } = await supabase
    .from('watchlist')
    .insert({ viewer_id: viewerId, tmdb_id: tmdbId, media_type: mediaType });
  if (error && error.code !== '23505') throw error; // already there: fine
}

export async function removeFromWatchlist(
  viewerId: string,
  tmdbId: number,
  mediaType: MediaType,
): Promise<void> {
  const { error } = await supabase
    .from('watchlist')
    .delete()
    .eq('viewer_id', viewerId)
    .eq('tmdb_id', tmdbId)
    .eq('media_type', mediaType);
  if (error) throw error;
}

// ─── Continue watching ────────────────────────────────────────────────────────

export async function fetchMyProgress(viewerId: string): Promise<WatchProgress[]> {
  const { data, error } = await supabase
    .from('watch_progress')
    .select('*')
    .eq('viewer_id', viewerId)
    .order('updated_at', { ascending: false })
    .limit(30);
  if (error) throw error;
  return data;
}

export type ProgressInput = {
  tmdb_id: number;
  media_type: MediaType;
  season: number | null;
  episode: number | null;
  position_seconds: number;
  duration_seconds: number;
};

export async function saveProgress(
  userId: string,
  viewerId: string,
  p: ProgressInput,
): Promise<void> {
  const { error } = await supabase.from('watch_progress').upsert(
    {
      user_id: userId,
      viewer_id: viewerId,
      ...p,
      position_seconds: Math.max(0, Math.round(p.position_seconds)),
      duration_seconds: Math.max(0, Math.round(p.duration_seconds)),
    },
    { onConflict: 'viewer_id,tmdb_id,media_type' },
  );
  if (error) throw error;
}

export async function deleteProgress(
  viewerId: string,
  tmdbId: number,
  mediaType: MediaType,
): Promise<void> {
  const { error } = await supabase
    .from('watch_progress')
    .delete()
    .eq('viewer_id', viewerId)
    .eq('tmdb_id', tmdbId)
    .eq('media_type', mediaType);
  if (error) throw error;
}

/** Record a finished movie or episode in the family history. */
export async function markWatched(
  userId: string,
  viewerId: string,
  tmdbId: number,
  mediaType: MediaType,
  season: number | null,
  episode: number | null,
): Promise<void> {
  const { error } = await supabase.from('watch_history').upsert(
    {
      user_id: userId,
      viewer_id: viewerId,
      tmdb_id: tmdbId,
      media_type: mediaType,
      season,
      episode,
      watched_at: new Date().toISOString(),
    },
    { onConflict: 'viewer_id,tmdb_id,media_type,season,episode' },
  );
  if (error) throw error;
}

export type WatchedEntry = { season: number | null; episode: number | null };

/** What this viewer has seen of one title: the film, or the episodes. */
export async function fetchWatched(
  viewerId: string,
  tmdbId: number,
  mediaType: MediaType,
): Promise<WatchedEntry[]> {
  const { data, error } = await supabase
    .from('watch_history')
    .select('season, episode')
    .eq('viewer_id', viewerId)
    .eq('tmdb_id', tmdbId)
    .eq('media_type', mediaType);
  if (error) throw error;
  return data;
}

export async function unmarkWatched(
  viewerId: string,
  tmdbId: number,
  mediaType: MediaType,
  season: number | null,
  episode: number | null,
): Promise<void> {
  let query = supabase
    .from('watch_history')
    .delete()
    .eq('viewer_id', viewerId)
    .eq('tmdb_id', tmdbId)
    .eq('media_type', mediaType);
  query = season === null ? query.is('season', null) : query.eq('season', season);
  query = episode === null ? query.is('episode', null) : query.eq('episode', episode);
  const { error } = await query;
  if (error) throw error;
}
