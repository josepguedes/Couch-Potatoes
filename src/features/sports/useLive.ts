import { useQuery } from '@tanstack/react-query';
import type { Addon } from '@/lib/database.types';
import { fetchLive } from './sports';

/** What the sports addons have on now, asked again while the page is open. */
export function useLive(addons: Addon[]) {
  return useQuery({
    queryKey: ['sports', addons.map((a) => [a.id, a.updated_at]), 'live'],
    queryFn: ({ signal }) => fetchLive(addons, signal),
    enabled: addons.length > 0,
    staleTime: 60_000,
    refetchInterval: 2 * 60_000,
    retry: 1,
  });
}
