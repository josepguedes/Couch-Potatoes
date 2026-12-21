import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from '@/components/toast/toast';
import { useUser } from '@/features/auth/auth-context';
import { useActiveViewerId } from '@/features/viewers/context';
import { useI18n } from '@/i18n/i18n';
import type { MediaType, WatchlistItem, WatchProgress } from '@/lib/database.types';
import {
  addToWatchlist,
  deleteProgress,
  fetchMyProgress,
  fetchMyWatchlist,
  fetchWatched,
  markWatched,
  removeFromWatchlist,
  saveProgress,
  unmarkWatched,
  type ProgressInput,
  type WatchedEntry,
} from './api';

export const libraryKeys = {
  watchlist: (viewerId: string | null) => ['library', viewerId, 'watchlist'] as const,
  progress: (viewerId: string | null) => ['library', viewerId, 'progress'] as const,
  watched: (viewerId: string | null, mediaType: MediaType, tmdbId: number) =>
    ['library', viewerId, 'watched', mediaType, tmdbId] as const,
};

// ─── Watchlist ────────────────────────────────────────────────────────────────

export function useWatchlist() {
  const viewerId = useActiveViewerId();
  return useQuery({
    queryKey: libraryKeys.watchlist(viewerId),
    queryFn: () => fetchMyWatchlist(viewerId!),
    enabled: Boolean(viewerId),
  });
}

export function useInWatchlist(tmdbId: number, mediaType: MediaType): boolean {
  const { data } = useWatchlist();
  return Boolean(data?.some((w) => w.tmdb_id === tmdbId && w.media_type === mediaType));
}

export function useToggleWatchlist() {
  const user = useUser();
  const viewerId = useActiveViewerId() ?? '';
  const queryClient = useQueryClient();
  const key = libraryKeys.watchlist(viewerId);
  const { t } = useI18n();
  const mutation = useMutation({
    mutationFn: ({
      tmdbId,
      mediaType,
      add,
    }: {
      tmdbId: number;
      mediaType: MediaType;
      add: boolean;
    }) =>
      add
        ? addToWatchlist(viewerId, tmdbId, mediaType)
        : removeFromWatchlist(viewerId, tmdbId, mediaType),
    onMutate: async ({ tmdbId, mediaType, add }) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<WatchlistItem[]>(key);
      queryClient.setQueryData<WatchlistItem[]>(key, (old = []) =>
        add
          ? [
              {
                id: -Date.now(),
                user_id: user.id,
                viewer_id: viewerId,
                tmdb_id: tmdbId,
                media_type: mediaType,
                added_at: new Date().toISOString(),
              },
              ...old,
            ]
          : old.filter((w) => !(w.tmdb_id === tmdbId && w.media_type === mediaType)),
      );
      return { previous };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.previous) queryClient.setQueryData(key, ctx.previous);
      toast.error(t('toast.error'));
    },
    onSuccess: (_d, { tmdbId, mediaType, add }) => {
      if (add) {
        toast.success(t('toast.addedLater'), {
          action: { label: t('toast.viewLibrary'), href: '/library' },
        });
      } else {
        toast.info(t('toast.removedLater'), {
          action: {
            label: t('toast.undo'),
            onClick: () => mutation.mutate({ tmdbId, mediaType, add: true }),
          },
        });
      }
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });
  return mutation;
}

// ─── Continue watching ────────────────────────────────────────────────────────

export function useMyProgress() {
  const viewerId = useActiveViewerId();
  return useQuery({
    queryKey: libraryKeys.progress(viewerId),
    queryFn: () => fetchMyProgress(viewerId!),
    enabled: Boolean(viewerId),
  });
}

export function useTitleProgress(tmdbId: number, mediaType: MediaType): WatchProgress | undefined {
  const { data } = useMyProgress();
  return data?.find((p) => p.tmdb_id === tmdbId && p.media_type === mediaType);
}

/** Writes progress and keeps the cached list in step (no refetch on every save). */
export function useProgressWriter() {
  const user = useUser();
  const viewerId = useActiveViewerId() ?? '';
  const queryClient = useQueryClient();
  const key = libraryKeys.progress(viewerId);

  const patchCache = (fn: (old: WatchProgress[]) => WatchProgress[]) =>
    queryClient.setQueryData<WatchProgress[]>(key, (old = []) => fn(old));

  return {
    save: async (p: ProgressInput) => {
      patchCache((old) => [
        { ...p, user_id: user.id, viewer_id: viewerId, updated_at: new Date().toISOString() },
        ...old.filter((o) => !(o.tmdb_id === p.tmdb_id && o.media_type === p.media_type)),
      ]);
      await saveProgress(user.id, viewerId, p);
    },
    remove: async (tmdbId: number, mediaType: MediaType) => {
      patchCache((old) => old.filter((o) => !(o.tmdb_id === tmdbId && o.media_type === mediaType)));
      await deleteProgress(viewerId, tmdbId, mediaType);
    },
    markWatched: async (
      tmdbId: number,
      mediaType: MediaType,
      season: number | null,
      episode: number | null,
    ) => {
      await markWatched(user.id, viewerId, tmdbId, mediaType, season, episode);
      await queryClient.invalidateQueries({
        queryKey: libraryKeys.watched(viewerId, mediaType, tmdbId),
      });
    },
  };
}

export function useRemoveProgress() {
  const writer = useProgressWriter();
  const { t } = useI18n();
  return useMutation({
    mutationFn: ({ tmdbId, mediaType }: { tmdbId: number; mediaType: MediaType }) =>
      writer.remove(tmdbId, mediaType),
    onSuccess: () => toast.info(t('toast.progressRemoved')),
    onError: () => toast.error(t('toast.error')),
  });
}

// ─── Seen ─────────────────────────────────────────────────────────────────────

const sameEntry = (a: WatchedEntry, b: WatchedEntry) =>
  a.season === b.season && a.episode === b.episode;

/**
 * Whether the film, or an episode, was seen, and the switch for it. Finishing something in
 * the player marks it; the viewer can mark or unmark it at any time.
 */
export function useWatched(tmdbId: number, mediaType: MediaType) {
  const user = useUser();
  const viewerId = useActiveViewerId();
  const queryClient = useQueryClient();
  const { t } = useI18n();
  const key = libraryKeys.watched(viewerId, mediaType, tmdbId);
  const { data = [] } = useQuery({
    queryKey: key,
    queryFn: () => fetchWatched(viewerId!, tmdbId, mediaType),
    enabled: Boolean(viewerId),
    // The player marks what is finished while this page stays open behind it.
    refetchOnMount: 'always',
  });
  const toggle = useMutation({
    mutationFn: ({ seen, season, episode }: WatchedEntry & { seen: boolean }) =>
      seen
        ? markWatched(user.id, viewerId!, tmdbId, mediaType, season, episode)
        : unmarkWatched(viewerId!, tmdbId, mediaType, season, episode),
    onMutate: async ({ seen, season, episode }) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<WatchedEntry[]>(key);
      const entry = { season, episode };
      queryClient.setQueryData<WatchedEntry[]>(key, (old = []) => [
        ...old.filter((w) => !sameEntry(w, entry)),
        ...(seen ? [entry] : []),
      ]);
      return { previous };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.previous) queryClient.setQueryData(key, ctx.previous);
      toast.error(t('toast.error'));
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });

  return {
    isSeen: (season: number | null = null, episode: number | null = null) =>
      data.some((w) => sameEntry(w, { season, episode })),
    setSeen: (seen: boolean, season: number | null = null, episode: number | null = null) =>
      toggle.mutate({ seen, season, episode }),
  };
}
