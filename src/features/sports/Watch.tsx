import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { mediaSupport } from '@/features/player/device';
import type { Addon } from '@/lib/database.types';
import { LivePlayer } from './LivePlayer';
import { fetchSources, rankSources, type SportsItem } from './sports';

export type Picked = { title: string; poster: string | null; ids: string[]; match?: boolean };

/** Asks for the sources of what was picked and hands them to the player. */
export function Watch({
  addon,
  picked,
  onNow,
  tv,
  onClose,
}: {
  addon: Addon;
  picked: Picked;
  onNow: SportsItem[] | undefined;
  /** In the app of the television: full screen, worked with the remote. */
  tv?: boolean;
  onClose: () => void;
}) {
  const support = useMemo(() => mediaSupport(), []);
  const sources = useQuery({
    queryKey: ['sports', addon.id, 'sources', picked.ids],
    queryFn: ({ signal }) => fetchSources(addon, picked.ids, signal),
    // Live links expire: ask again every time something is opened.
    gcTime: 0,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    retry: 1,
  });
  const ranked = useMemo(
    () =>
      rankSources(sources.data ?? [], {
        canPlayHevc: support.canPlayHevc,
        secure: window.location.protocol === 'https:',
      }),
    [sources.data, support],
  );

  return (
    <LivePlayer
      key={picked.ids.join()}
      title={picked.title}
      poster={picked.poster}
      loading={sources.isFetching}
      failed={sources.isError}
      playable={ranked.playable}
      gone={Boolean(picked.match && onNow && !onNow.some((m) => m.id === picked.ids[0]))}
      tv={tv}
      onRetry={() => void sources.refetch()}
      onClose={onClose}
    />
  );
}
