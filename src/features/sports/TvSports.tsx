/*
 * Sports in the app of the television: the page is drawn by the television's screen (as every
 * other one there), and what is picked plays over it.
 */
import { useQuery } from '@tanstack/react-query';
import { useEffect, useEffectEvent, useState } from 'react';
import { useEnabledAddons } from '@/features/addons/hooks';
import type { TvPage, TvRow } from '@/features/cast/protocol';
import { onTvChoice } from '@/features/cast/tv';
import { mediaSupport } from '@/features/player/device';
import { useI18n } from '@/i18n/i18n';
import { fetchFixtures, COMPETITIONS } from './schedule';
import { bySport, sportsAddons } from './sports';
import { eventsOf, isOpen, sportTvEvents, withDazn, withoutOver, withoutPlaced } from './events';
import { useDaznGuide } from './dazn';
import { useSportTvGuide } from './sportTv';
import { useNow } from './useNow';
import { SPORT_NAMES } from './names';
import { useLive } from './useLive';
import { useMySports } from './useMySports';
import { Watch, type Picked } from './Watch';

/** How many coming matches fit a row that is crossed one press at a time. */
const COMING = 20;

export function TvSports({
  usePageOf,
}: {
  usePageOf: (page: Omit<TvPage, 'id' | 'back' | 'side'> | null) => void;
}) {
  const { t, lang } = useI18n();
  const addons = useEnabledAddons();
  const sources = sportsAddons(addons.data ?? []);
  const onNow = useLive(sources);
  const [{ sports: mine }] = useMySports();
  const [picked, setPicked] = useState<Picked | null>(null);
  // Chosen on a computer or a phone; here everything, while nothing was chosen on this set.
  const followed = mine ?? Object.keys(COMPETITIONS);
  const calendar = useQuery({
    queryKey: ['sports', 'calendar', [...followed].sort()],
    queryFn: ({ signal }) => fetchFixtures(followed, signal),
    staleTime: 10 * 60_000,
    refetchInterval: (query) =>
      query.state.data?.some((f) => isOpen(f, Date.now())) ? 60_000 : 5 * 60_000,
    retry: 1,
  });

  const nameOf = (sport: string) => {
    const key = SPORT_NAMES[sport];
    return key ? t(key) : sport;
  };
  const choices = new Map<string, Picked>();
  const hm = new Intl.DateTimeFormat(lang === 'pt' ? 'pt-PT' : 'en-GB', {
    hour: '2-digit',
    minute: '2-digit',
  });
  const now = useNow();
  const sportTv = useSportTvGuide();
  const dazn = useDaznGuide();
  // What the calendar has on today is live from half an hour before it starts.
  const events = eventsOf(
    withDazn(calendar.data ?? [], dazn.data, followed),
    onNow.data ?? [],
    now,
    mediaSupport().canPlayHevc,
    { sportTv: sportTv.data, dazn: dazn.data },
  );
  const fixtures = withDazn(calendar.data ?? [], dazn.data, followed);
  const onGuide = sportTvEvents(
    sportTv.data,
    onNow.data ?? [],
    events,
    now,
    mediaSupport().canPlayHevc,
    followed,
  );
  const ours = [...events, ...onGuide];
  const items = [...withoutPlaced(withoutOver(onNow.data ?? [], fixtures, now), ours), ...ours];
  const rows: TvRow[] = bySport(items)
    .filter((s) => !mine || s.sport === 'Sports' || mine.includes(s.sport))
    .flatMap((s) => {
      const matches = s.matches.map((m) => {
        choices.set(m.id, { title: m.name, poster: m.poster, ids: m.ids ?? [m.id], match: m.id });
        // Listed from half an hour before, played from five minutes before.
        const waiting = m.opensAt !== undefined && m.opensAt > now;
        return {
          text: m.name,
          sub: waiting ? `${t('sports.opensAt')} ${hm.format(m.opensAt)}` : t('sports.live'),
          image: m.poster ?? m.logos?.[0] ?? undefined,
          act: waiting ? 'soon' : `live:${m.id}`,
        };
      });
      return matches.length
        ? [{ name: nameOf(s.sport), shape: 'scene' as const, items: matches }]
        : [];
    });
  const when = new Intl.DateTimeFormat(lang === 'pt' ? 'pt-PT' : 'en-GB', {
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
  const coming = (calendar.data ?? []).filter((f) => f.start > now).slice(0, COMING);
  if (coming.length)
    rows.push({
      name: t('sports.upcoming'),
      shape: 'scene',
      items: coming.map((f) => ({
        text: f.name,
        sub: `${when.format(f.start)} · ${f.league}`,
        image: f.teams[0]?.logo ?? undefined,
        act: 'soon',
      })),
    });

  usePageOf(
    addons.isPending || (sources.length && onNow.isPending)
      ? null
      : {
          title: t('nav.sports'),
          about: rows.length ? undefined : t(sources.length ? 'sports.empty' : 'sports.noAddon'),
          rows: rows.length
            ? rows
            : [{ name: '', shape: 'button', items: [{ text: t('nav.home'), act: 'side:home' }] }],
        },
  );
  const hear = useEffectEvent((act: string) => {
    if (act.startsWith('live:')) setPicked(choices.get(act.slice('live:'.length)) ?? null);
  });
  useEffect(() => onTvChoice((act) => hear(act)), []);

  return picked && sources.length ? (
    <Watch addons={sources} picked={picked} onNow={items} tv onClose={() => setPicked(null)} />
  ) : null;
}
