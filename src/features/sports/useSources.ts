import { queryOptions, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import type { AddonStream } from '@/features/addons/stremio';
import { estimateBandwidth, mediaSupport } from '@/features/player/device';
import type { Addon } from '@/lib/database.types';
import { asTheyAnswer } from './probe';
import { fetchSources, forSpeed, rankSources } from './sports';

/** How long the pointer rests on a card before its sources are looked for, in ms. */
const INTENT_MS = 80;

/**
 * The sources of a match or channel. The list fills while it is being fetched: the first source
 * that answers is there at once, and the others join it behind.
 */
export function sourcesQuery(client: QueryClient, addons: Addon[], ids: string[]) {
  const queryKey = ['sports', addons.map((a) => a.id), 'sources', ids];
  return queryOptions({
    queryKey,
    queryFn: ({ signal }) => {
      const { canPlayHevc } = mediaSupport();
      // Plain http is left to the probe: from an https page it fails there.
      const secure = window.location.protocol === 'https:';
      const order = (found: AddonStream[]) =>
        forSpeed(rankSources(found, { canPlayHevc, secure }).playable, estimateBandwidth());
      return asTheyAnswer<AddonStream>(
        (add) => fetchSources(addons, ids, signal, (found) => add(order(found))),
        (good) => client.setQueryData(queryKey, good),
        signal,
      );
    },
    // Live links expire, but not at once: opened again within a minute, it starts right away.
    gcTime: 60_000,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    retry: 1,
  });
}

/** Looks for the sources of a card before it is picked: resting on it is enough. */
export function useWarm(addons: Addon[]) {
  const client = useQueryClient();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return {
    warm: (ids: string[]) => {
      clearTimeout(timer.current);
      timer.current = setTimeout(
        () => void client.prefetchQuery(sourcesQuery(client, addons, ids)),
        INTENT_MS,
      );
    },
    cool: () => clearTimeout(timer.current),
  };
}
