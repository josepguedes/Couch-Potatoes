import { useQuery } from '@tanstack/react-query';
import type { Addon } from '@/lib/database.types';
import { fetchLive } from './sports';

/** What the sports addon has on now, asked again while the page is open. */
export function useLive(addon: Addon | null) {
  return useQuery({
    queryKey: ['sports', addon?.id, addon?.updated_at, 'live'],
    queryFn: ({ signal }) => fetchLive(addon!, signal),
    enabled: Boolean(addon),
    staleTime: 60_000,
    refetchInterval: 2 * 60_000,
    retry: 1,
  });
}
