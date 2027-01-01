/*
 * Live TV in the app of the television: the channels are a page drawn by the television's screen
 * (as every other one there), a channel plays over it, and up and down change the channel.
 */
import { useQuery } from '@tanstack/react-query';
import { useEffect, useEffectEvent, useMemo, useState } from 'react';
import { useEnabledAddons } from '@/features/addons/hooks';
import type { TvPage, TvRow } from '@/features/cast/protocol';
import { onTvChoice } from '@/features/cast/tv';
import { mediaSupport } from '@/features/player/device';
import { Watch, type Picked } from '@/features/sports/Watch';
import { useI18n } from '@/i18n/i18n';
import { fetchChannels, tvAddons, useLogoCards, type TvChannel } from './tv';

const LAST_KEY = 'cp.tv.last';

/** The channel last watched, by its key: the page puts it first. */
const lastWatched = () => {
  try {
    return localStorage.getItem(LAST_KEY);
  } catch {
    return null;
  }
};

export function TvChannels({
  usePageOf,
}: {
  usePageOf: (page: Omit<TvPage, 'id' | 'back' | 'side'> | null) => void;
}) {
  const { t } = useI18n();
  const addons = useEnabledAddons();
  const sources = useMemo(() => tvAddons(addons.data ?? []), [addons.data]);
  const canPlayHevc = useMemo(() => mediaSupport().canPlayHevc, []);
  const shelves = useQuery({
    queryKey: ['tv', 'channels', sources.map((a) => [a.id, a.updated_at])],
    queryFn: ({ signal }) => fetchChannels(sources, canPlayHevc, signal),
    enabled: sources.length > 0,
    staleTime: 10 * 60_000,
    retry: 1,
  });
  /** Every channel in the order of the page, so that the next one is the next on the screen. */
  const flat = useMemo(() => (shelves.data ?? []).flatMap((s) => s.channels), [shelves.data]);
  const [at, setAt] = useState<number | null>(null);

  const rows: TvRow[] = [];
  const last = lastWatched();
  const cards = useLogoCards(flat);
  const lastAt = last ? flat.findIndex((c) => c.key === last) : -1;
  if (lastAt >= 0)
    rows.push({
      name: '',
      shape: 'button',
      items: [{ text: `${t('tv.last')}: ${flat[lastAt]!.name}`, main: true, act: `ch:${lastAt}` }],
    });
  let n = 0;
  for (const shelf of shelves.data ?? [])
    rows.push({
      name: shelf.name,
      shape: 'wide',
      items: shelf.channels.map((c) => ({
        text: c.name,
        image: c.banner ?? c.poster ?? cards[c.key],
        badge: String(n++ + 1),
        act: `ch:${n - 1}`,
      })),
    });

  usePageOf(
    addons.isPending || (sources.length && shelves.isPending)
      ? null
      : {
          title: t('nav.tv'),
          about: rows.length ? undefined : t(sources.length ? 'tv.empty' : 'tv.noAddon'),
          rows: rows.length
            ? rows
            : [{ name: '', shape: 'button', items: [{ text: t('nav.home'), act: 'side:home' }] }],
        },
  );

  const hear = useEffectEvent((act: string) => {
    if (act.startsWith('ch:')) setAt(Number(act.slice(3)));
  });
  useEffect(() => onTvChoice((act) => hear(act)), []);

  const channel: TvChannel | undefined = at === null ? undefined : flat[at];
  useEffect(() => {
    if (!channel) return;
    try {
      localStorage.setItem(LAST_KEY, channel.key);
    } catch {
      // Not kept: the page just has no "last channel".
    }
  }, [channel]);

  if (at === null || !channel) return null;
  return (
    <Watch
      addons={sources}
      picked={pickedOf(channel, at)}
      onNow={undefined}
      tv
      // Up is the next channel and down the one before, round and round the whole list.
      onZap={(step) =>
        setAt((i) => ((((i ?? 0) + step) % flat.length) + flat.length) % flat.length)
      }
      onClose={() => setAt(null)}
    />
  );
}

/** The number is the place on the page: it is what is said when changing channel. */
const pickedOf = (c: TvChannel, at: number): Picked => ({
  title: `${at + 1} · ${c.name}`,
  poster: c.poster,
  ids: c.ids,
});
