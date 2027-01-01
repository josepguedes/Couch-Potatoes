import { queryOptions, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import type { AddonStream } from '@/features/addons/stremio';
import { estimateBandwidth, mediaSupport } from '@/features/player/device';
import type { Addon } from '@/lib/database.types';
import { asTheyAnswer } from './probe';
import { isOtherSport } from './offTopic';
import { needsRelay, relayBase, viaRelay } from './relay';
import { fetchSources, forSpeed, rankSources, sourceChannel } from './sports';

/** How long the pointer rests on a card before its sources are looked for, in ms. */
const INTENT_MS = 80;

/**
 * The sources of a match or channel. The list fills while it is being fetched: the first source
 * that answers is there at once, and the others join it behind.
 */
export function sourcesQuery(
  client: QueryClient,
  addons: Addon[],
  ids: string[],
  /** The game, when it is one: its sport and its title, to leave out channels of other sports. */
  game?: { sport?: string; title: string },
) {
  const queryKey = ['sports', addons.map((a) => a.id), 'sources', ids, game?.sport ?? null];
  return queryOptions({
    queryKey,
    queryFn: async ({ signal }) => {
      const { canPlayHevc } = mediaSupport();
      // With the server of this computer up, the links go through it (see relay.ts).
      const relay = await relayBase();
      const through = (s: AddonStream): AddonStream =>
        relay && needsRelay(s.href) ? { ...s, href: viaRelay(relay, s.href) } : s;
      // Plain http is left to the probe: from an https page it fails there.
      const secure = window.location.protocol === 'https:';
      // Where each channel first appears in the list asked for: the order of who to trust.
      const first = new Map<string, number>();
      const order = (found: AddonStream[]) => {
        for (const s of found) {
          const name = sourceChannel(s);
          first.set(name, Math.min(first.get(name) ?? Infinity, s.at ?? 0));
        }
        return forSpeed(
          rankSources(found, { canPlayHevc, secure }).playable.filter(
            (s) => !game || !isOtherSport(s, game.sport, game.title),
          ),
          estimateBandwidth(),
        ).map(through);
      };
      const channel = (s: AddonStream) => -(first.get(sourceChannel(s)) ?? 1_000);
      return asTheyAnswer<AddonStream>(
        (add) => fetchSources(addons, ids, signal, (found) => add(order(found))),
        (good) => client.setQueryData(queryKey, good),
        signal,
        undefined,
        channel,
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
