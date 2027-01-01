import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert } from '@/components/ui/Alert';
import { LoadingImage } from '@/components/ui/LoadingImage';
import { Segments } from '@/components/ui/Segments';
import { Spinner } from '@/components/ui/Spinner';
import { useEnabledAddons } from '@/features/addons/hooks';
import { isAdminRole } from '@/features/admin/permissions';
import { mediaSupport } from '@/features/player/device';
import { useMyProfile } from '@/features/profiles/hooks';
import { useI18n } from '@/i18n/i18n';
import type { Addon } from '@/lib/database.types';
import { SPORT_NAMES } from './names';
import { Calendar } from './Calendar';
import { eventsOf, isOpen, sportTvEvents, withDazn, withoutOver, withoutPlaced } from './events';
import { COMPETITIONS, fetchFixtures } from './schedule';
import { SportPicker } from './SportPicker';
import { bySport, shelfAddon, sportsAddons, type SportsItem } from './sports';
import { Shelves } from './Shelves';
import { useLive } from './useLive';
import { useDaznGuide } from './dazn';
import { useSportTvGuide } from './sportTv';
import { useNow } from './useNow';
import { useWarm } from './useSources';
import { Watch, type Picked } from './Watch';
import { useMySports } from './useMySports';
import { isFavourite, toggledGame, toggledTeam } from './preferences';
import { gameOf } from './guide';

/** Live sport and what is coming, for every member. */
export function SportsPage() {
  const { t } = useI18n();
  const { data: profile, isPending } = useMyProfile();
  const addons = useEnabledAddons();
  if (isPending || addons.isPending) return <Spinner className="text-accent size-8" />;
  const sources = sportsAddons(addons.data ?? []);

  return (
    <div className="flex flex-col gap-8">
      {sources.length ? (
        <Sports addons={sources} />
      ) : (
        <p className="border-border text-muted rounded-xl border border-dashed p-6 text-center">
          {t('sports.noAddon')}{' '}
          {isAdminRole(profile?.role) && (
            <Link to="/admin/addons" className="text-accent underline">
              {t('admin.nav.addons')}
            </Link>
          )}
        </p>
      )}
    </div>
  );
}

function Sports({ addons }: { addons: Addon[] }) {
  const { t, lang } = useI18n();
  const onNow = useLive(addons);
  const [search, setSearch] = useState('');
  const [picked, setPicked] = useState<Picked | null>(null);
  const [prefs, savePrefs] = useMySports();
  const mine = prefs.sports;
  const [picking, setPicking] = useState(false);
  const [tab, setTab] = useState<Tab | null>(null);
  const support = useMemo(() => mediaSupport(), []);

  const { warm, cool } = useWarm(addons);
  // The player's engine, fetched before the first click needs it.
  useEffect(() => void import('hls.js'), []);

  const wanted = search.trim().toLowerCase();
  const wantedSports = mine ?? [];
  const calendar = useQuery({
    queryKey: ['sports', 'calendar', [...wantedSports].sort()],
    queryFn: ({ signal }) => fetchFixtures(wantedSports, signal),
    enabled: wantedSports.length > 0,
    staleTime: 10 * 60_000,
    // A game being played is asked about every minute: the schedule is what says it is over.
    refetchInterval: (query) => {
      const at = Date.now();
      const busy = query.state.data?.some((f) => isOpen(f, at));
      return busy ? 60_000 : 5 * 60_000;
    },
    retry: 1,
  });
  const now = useNow();
  const sportTv = useSportTvGuide();
  const dazn = useDaznGuide();
  const chosen = (calendar.data ?? []).filter((f) => !prefs.off.includes(f.competition));
  const coming = chosen.filter((f) => f.name.toLowerCase().includes(wanted));
  // What the calendar has on today, made live from half an hour before it starts.
  const fixtures = withDazn(chosen, dazn.data, wantedSports);
  const events = eventsOf(fixtures, onNow.data ?? [], now, support.canPlayHevc, {
    sportTv: sportTv.data,
    dazn: dazn.data,
  });
  // What Sport TV's guide has on, made live on its own channel, and what the addon lists, less
  // what is over and what is already ours.
  const onGuide = sportTvEvents(
    sportTv.data,
    onNow.data ?? [],
    events,
    now,
    support.canPlayHevc,
    wantedSports,
  );
  const ours = [...events, ...onGuide];
  const items = [...withoutPlaced(withoutOver(onNow.data ?? [], fixtures, now), ours), ...ours];
  const sections = bySport(items);
  const shown = sections
    .map((s) => ({
      ...s,
      matches: s.matches.filter((m) => m.name.toLowerCase().includes(wanted)),
    }))
    .filter((s) => s.matches.length);
  const nameOf = (sport: string) => {
    const key = SPORT_NAMES[sport];
    return key ? t(key) : sport;
  };

  const close = useCallback(() => setPicked(null), []);
  const open = (m: SportsItem) =>
    setPicked({ title: m.name, poster: m.poster, ids: m.ids ?? [m.id], match: m.id });

  const followed = shown.filter((s) => wantedSports.includes(s.sport) || s.sport === 'Sports');
  const withMatches = followed.filter((s) => s.matches.length);

  const toggleTeam = (sport: string, team: string) =>
    savePrefs({ teams: toggledTeam(prefs.teams, sport, team) });
  const followsOne = (sport: string, m: SportsItem) =>
    gameOf(m.name)?.teams.some((team) => isFavourite(prefs.teams, sport, team)) ?? false;
  // Until one is picked: what is on now, or else what comes next.
  const open_ = tab ?? (onNow.isPending || withMatches.length ? 'live' : 'coming');
  const shelf = shelfAddon(addons);
  const live = withMatches.map((s) => ({
    ...s,
    matches: [...s.matches].sort(
      (a, b) => Number(followsOne(s.sport, b)) - Number(followsOne(s.sport, a)),
    ),
  }));

  const options = [...new Set([...Object.keys(COMPETITIONS), ...sections.map((s) => s.sport)])]
    .filter((sport) => sport !== 'Sports')
    .map((sport) => ({ id: sport, name: nameOf(sport) }));

  const clock = new Intl.DateTimeFormat(lang === 'pt' ? 'pt-PT' : 'en-GB', {
    hour: '2-digit',
    minute: '2-digit',
  });
  const cardsOf = (s: { sport: string; matches: SportsItem[] }) =>
    s.matches.map((m) => ({
      key: m.id,
      name: m.name,
      poster: m.poster,
      logos: m.logos,
      // A match made from the calendar says it is today's, and when it starts.
      league: m.genres[1] ?? null,
      note:
        m.id.startsWith('event:') && m.when
          ? `${t('sports.today')} · ${clock.format(new Date(m.when))}`
          : null,
      teams: gameOf(m.name)?.teams,
      favourite: followsOne(s.sport, m),
      opensAt: m.opensAt && m.opensAt > now ? m.opensAt : undefined,
      open: () => open(m),
      warm: () => warm(m.ids ?? [m.id]),
    }));

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="app:text-5xl app:font-semibold app:tracking-[-0.03em] text-3xl font-bold">
          {t('nav.sports')}
        </h1>
        <div className="flex flex-wrap items-center gap-3">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('nav.search')}
            aria-label={t('nav.search')}
            className="bg-text/[0.07] focus:bg-text/10 h-10 w-full max-w-xs rounded-full px-5 text-sm transition-colors"
          />
          {mine && !picking && (
            <button
              type="button"
              onClick={() => setPicking(true)}
              className="bg-text/[0.07] hover:bg-text/15 h-10 rounded-full px-5 text-sm font-semibold transition-colors"
            >
              {t('sports.mine')}
            </button>
          )}
        </div>
      </div>

      {!mine || picking ? (
        <SportPicker
          options={options}
          chosen={wantedSports}
          off={prefs.off}
          onSave={(sports, off) => {
            savePrefs({ sports, off });
            setPicking(false);
          }}
        />
      ) : (
        <>
          <div className="self-start">
            <Segments
              label={t('nav.sports')}
              value={open_}
              onPick={setTab}
              options={[
                { id: 'live', label: t('sports.live') },
                { id: 'coming', label: t('sports.upcoming') },
                ...(shelf ? [{ id: 'addon' as const, label: shelf.name }] : []),
              ]}
            />
          </div>

          {open_ === 'addon' && shelf ? (
            <Shelves
              addon={shelf}
              wanted={wanted}
              cardOf={(m) => (
                <Card
                  name={m.name}
                  poster={m.poster}
                  note={m.genres[1] ?? null}
                  open={() => setPicked({ title: m.name, poster: m.poster, ids: [m.id] })}
                  warm={() => warm([m.id])}
                  cool={cool}
                />
              )}
            />
          ) : open_ === 'coming' ? (
            calendar.isPending ? (
              <Loading />
            ) : calendar.isError ? (
              <Alert tone="error">{t('error.generic')}</Alert>
            ) : coming.length ? (
              <Calendar
                fixtures={coming}
                nameOf={nameOf}
                teams={prefs.teams}
                onTeam={toggleTeam}
                games={prefs.games}
                onGame={(f) => savePrefs({ games: toggledGame(prefs.games, f, Date.now()) })}
              />
            ) : (
              <Empty />
            )
          ) : onNow.isPending ? (
            <Loading />
          ) : onNow.isError ? (
            <Alert tone="error">{t('error.generic')}</Alert>
          ) : live.length === 0 ? (
            <Empty />
          ) : (
            live.map((s) => (
              <section key={s.sport} aria-label={nameOf(s.sport)} className="flex flex-col gap-8">
                <h2 className="flex items-center gap-2.5 text-lg font-bold tracking-tight sm:text-xl">
                  <span aria-hidden className="bg-accent app:hidden h-5 w-1 rounded-full" />
                  {nameOf(s.sport)}
                </h2>
                {leaguesOf(cardsOf(s)).map(({ league, cards }) => (
                  <div key={league ?? ''} className="flex flex-col gap-4">
                    {league && <h3 className="text-muted text-sm font-semibold">{league}</h3>}
                    <ul className="grid grid-cols-1 gap-x-4 gap-y-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                      {cards.map(({ key, ...card }) => (
                        <li key={key}>
                          <Card {...card} cool={cool} />
                          {card.teams && (
                            <div className="mt-2 flex flex-wrap gap-2">
                              {card.teams.map((team) => {
                                const on = isFavourite(prefs.teams, s.sport, team);
                                return (
                                  <button
                                    key={team}
                                    type="button"
                                    aria-pressed={on}
                                    aria-label={t('sports.favourite', { team })}
                                    onClick={() => toggleTeam(s.sport, team)}
                                    className="bg-text/[0.07] text-muted hover:bg-text/15 aria-pressed:text-accent max-w-full truncate rounded-full px-3 py-1 text-xs font-semibold"
                                  >
                                    {on ? '★' : '☆'} {team}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </section>
            ))
          )}
        </>
      )}

      {picked && <Watch addons={addons} picked={picked} onNow={items} onClose={close} />}
    </>
  );
}

/** A sport's cards split by league, in the order they first appear; those with none come first. */
function leaguesOf<T extends { league: string | null }>(cards: T[]) {
  const groups = new Map<string | null, T[]>();
  for (const c of cards) groups.set(c.league, [...(groups.get(c.league) ?? []), c]);
  return [...groups]
    .sort(([a], [b]) => Number(a !== null) - Number(b !== null))
    .map(([league, cards]) => ({ league, cards }));
}

type Tab = 'live' | 'coming' | 'addon';

function Loading() {
  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-6 md:grid-cols-3 xl:grid-cols-4">
      {Array.from({ length: 8 }, (_, i) => (
        <li key={i} className="cp-card aspect-video animate-pulse" />
      ))}
    </ul>
  );
}

function Empty() {
  const { t } = useI18n();
  return <p className="text-muted py-8 text-sm">{t('sports.empty')}</p>;
}

/** The time left until then, to the second: `24m 10s`, or `1h 05m 10s` from an hour. */
function Until({ at }: { at: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const s = Math.max(0, Math.ceil((at - now) / 1000));
  const pad = (n: number) => String(n).padStart(2, '0');
  const [h, m] = [Math.floor(s / 3600), Math.floor((s % 3600) / 60)];
  return (
    <span className="tabular-nums">{`${h ? `${h}h ${pad(m)}m` : `${m}m`} ${pad(s % 60)}s`}</span>
  );
}

/** A match or a channel, drawn as the wide cards of the rest of the app. */
function Card({
  name,
  poster,
  logos,
  note,
  opensAt,
  open,
  warm,
  cool,
  favourite,
}: {
  name: string;
  poster: string | null;
  /** The crests of a match made from the calendar, drawn while it has no picture. */
  logos?: string[];
  note: string | null;
  /** Not open to play yet: when it is (a countdown is shown until then). */
  opensAt?: number;
  open: () => void;
  warm: () => void;
  cool: () => void;
  /** One of the viewer's teams plays. */
  favourite?: boolean;
}) {
  const { t } = useI18n();
  return (
    <button
      type="button"
      onClick={opensAt ? undefined : open}
      aria-disabled={opensAt ? true : undefined}
      onPointerEnter={opensAt ? undefined : warm}
      onPointerLeave={cool}
      onFocus={opensAt ? undefined : warm}
      title={name}
      className={`group block w-full rounded-2xl text-left ${opensAt ? 'cursor-default' : ''}`}
    >
      <div className={`cp-card relative aspect-video ${favourite ? 'ring-accent ring-2' : ''}`}>
        {poster && (
          <LoadingImage
            src={poster}
            alt=""
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            className="size-full object-cover duration-700 ease-[cubic-bezier(.22,1,.36,1)] group-hover:scale-105"
          />
        )}
        {!poster && !logos?.length && name.includes(' vs ') && (
          <p className="from-text/15 to-text/[0.04] absolute inset-0 flex items-center justify-center bg-gradient-to-br p-6 text-center text-lg leading-tight font-bold">
            {name}
          </p>
        )}
        {!poster && logos && logos.length > 0 && (
          <div className="from-text/15 to-text/[0.04] absolute inset-0 flex items-center justify-center gap-6 bg-gradient-to-br p-6">
            {logos.map((logo, i) => (
              <span key={logo} className="contents">
                {i > 0 && <span className="text-muted text-sm font-semibold">vs</span>}
                <img
                  src={logo}
                  alt=""
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="max-h-full min-h-0 max-w-[40%] object-contain"
                />
              </span>
            ))}
          </div>
        )}
        {opensAt && (
          <div className="bg-bg/90 absolute inset-0 grid place-items-center text-center">
            <div>
              <p className="text-[11px] font-semibold tracking-[0.18em] text-white/70 uppercase">
                {t('sports.opensIn')}
              </p>
              <p className="text-2xl font-semibold text-white">
                <Until at={opensAt} />
              </p>
            </div>
          </div>
        )}
      </div>
      <p className="mt-3 line-clamp-1 font-semibold">{name}</p>
      {note && <p className="text-muted line-clamp-1 text-sm">{note}</p>}
    </button>
  );
}
