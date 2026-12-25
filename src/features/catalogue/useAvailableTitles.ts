import { useQueries } from '@tanstack/react-query';
import { useEnabledAddons } from '@/features/addons/hooks';
import { setCachedStreams } from '@/features/player/cache';
import { hasPlayableSource } from '@/features/player/playable';
import {
  addonsVersion,
  fetchAllStreams,
  useServerAvailable,
  videoKeyOf,
} from '@/features/player/streams';
import { isUnreleased } from '@/features/upcoming/release';
import { useI18n } from '@/i18n/i18n';
import { tmdbGet } from '@/lib/tmdb/client';
import { dateOf, kindOf, type MediaKind, type MediaSummary } from '@/lib/tmdb/types';

/** Titles checked at first; more only when too few of them can be played. */
const FIRST_BATCH = 12;
const MAX_CANDIDATES = 24;

/**
 * The first `max` titles of a list that are out and can actually be played: not "coming
 * soon", and with at least one source in the installed addons. Each title is asked once
 * (and remembered for hours); the order of the list is kept. `checking` is true until the
 * answer is final.
 */
export function useAvailableTitles(
  items: MediaSummary[] | undefined,
  max = 10,
  defaultKind: MediaKind = 'movie',
) {
  const { lang } = useI18n();
  const { data: addons, isPending: addonsPending } = useEnabledAddons();
  const server = useServerAvailable();

  const candidates = (items ?? [])
    .filter((m) => m.poster_path && !isUnreleased(dateOf(m)))
    .slice(0, MAX_CANDIDATES);
  const ready = !addonsPending && !server.isPending;
  const serverAvailable = server.data === true;

  // Ask in the order of the list; widen the search only if the first batch isn't enough.
  const versions = addonsVersion(addons ?? []);
  const run = (limit: number) =>
    candidates.map((item, i) => {
      const kind = kindOf(item, defaultKind);
      return {
        queryKey: ['playable', kind, item.id, versions, serverAvailable],
        enabled: ready && i < limit,
        staleTime: 6 * 60 * 60 * 1000,
        retry: 0,
        queryFn: async ({ signal }: { signal: AbortSignal }) => {
          // With the title itself: our proxy doesn't forward `/external_ids` on its own.
          const { external_ids: ids } = await tmdbGet<{
            external_ids?: { imdb_id?: string | null };
          }>(`${kind}/${item.id}`, lang, { append_to_response: 'external_ids' }, signal);
          if (!ids?.imdb_id) return false;
          const ep = kind === 'tv' ? { season: 1, episode: 1 } : null;
          const streams = await fetchAllStreams(addons ?? [], kind, ids.imdb_id, ep, signal);
          // Warms the player's own cache, so pressing Play on it starts at once.
          if (streams.length) setCachedStreams(videoKeyOf(kind, ids.imdb_id, ep), streams);
          return hasPlayableSource(streams, serverAvailable);
        },
      };
    });

  const settledAmong = (qs: { status: string }[], n: number) =>
    qs.slice(0, n).every((q) => q.status !== 'pending');

  const first = useQueries({ queries: run(FIRST_BATCH) });
  const firstOk = first.filter((q) => q.data === true).length;
  const widen =
    ready && settledAmong(first, FIRST_BATCH) && firstOk < max && candidates.length > FIRST_BATCH;
  const limit = widen ? MAX_CANDIDATES : FIRST_BATCH;
  const all = useQueries({ queries: run(limit) });

  const available = candidates.filter((_, i) => all[i]?.data === true).slice(0, max);
  const checking = !ready || !settledAmong(all, Math.min(limit, candidates.length));
  return { available, checking: checking && available.length < max };
}
