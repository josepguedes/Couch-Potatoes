import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { AddonStream } from '@/features/addons/stremio';
import type { Addon } from '@/lib/database.types';
import { LivePlayer } from './LivePlayer';
import type { SportsItem } from './sports';
import { sourcesQuery } from './useSources';

export type Picked = { title: string; poster: string | null; ids: string[]; match?: string };

const NONE: AddonStream[] = [];

/** Asks for the sources of what was picked and hands them to the player. */
export function Watch({
  addons,
  picked,
  onNow,
  tv,
  onClose,
}: {
  addons: Addon[];
  picked: Picked;
  onNow: SportsItem[] | undefined;
  /** In the app of the television: full screen, worked with the remote. */
  tv?: boolean;
  onClose: () => void;
}) {
  const client = useQueryClient();
  const query = sourcesQuery(client, addons, picked.ids);
  const sources = useQuery(query);
  return (
    <LivePlayer
      key={picked.ids.join()}
      title={picked.title}
      poster={picked.poster}
      finding={sources.isFetching}
      failed={sources.isError}
      playable={sources.data ?? NONE}
      gone={Boolean(picked.match && onNow && !onNow.some((m) => m.id === picked.match))}
      tv={tv}
      // Emptied first: the links that just failed must not be opened again meanwhile.
      onRetry={() => void client.resetQueries({ queryKey: query.queryKey })}
      onClose={onClose}
    />
  );
}
