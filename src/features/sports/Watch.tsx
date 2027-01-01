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
  noChat,
  onZap,
  onClose,
}: {
  addons: Addon[];
  picked: Picked;
  onNow: SportsItem[] | undefined;
  /** In the app of the television: full screen, worked with the remote. */
  tv?: boolean;
  /** No chat beside the video. */
  noChat?: boolean;
  /** On a television: up and down change the channel (1 the next, -1 the one before). */
  onZap?: (step: 1 | -1) => void;
  onClose: () => void;
}) {
  const client = useQueryClient();
  const match = picked.match ? onNow?.find((m) => m.id === picked.match) : undefined;
  const query = sourcesQuery(
    client,
    addons,
    picked.ids,
    match ? { sport: match.genres[0], title: match.name } : undefined,
  );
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
      noChat={noChat}
      onZap={onZap}
      // Emptied first: the links that just failed must not be opened again meanwhile.
      onRetry={() => void client.resetQueries({ queryKey: query.queryKey })}
      onClose={onClose}
    />
  );
}
