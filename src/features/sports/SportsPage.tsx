import { useQuery } from '@tanstack/react-query';
import { useCallback, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert } from '@/components/ui/Alert';
import { LoadingImage } from '@/components/ui/LoadingImage';
import { Segments } from '@/components/ui/Segments';
import { Spinner } from '@/components/ui/Spinner';
import { useEnabledAddons } from '@/features/addons/hooks';
import { isAdminRole } from '@/features/admin/permissions';
import { ScrollRow } from '@/features/catalogue/MediaRow';
import { WIDE_ITEM } from '@/features/catalogue/WideCard';
import { mediaSupport } from '@/features/player/device';
import { useMyProfile } from '@/features/profiles/hooks';
import { useI18n } from '@/i18n/i18n';
import type { Addon } from '@/lib/database.types';
import { SPORT_NAMES } from './names';
import { Calendar } from './Calendar';
import { COMPETITIONS, fetchFixtures } from './schedule';
import { SportPicker } from './SportPicker';
import { bySport, groupChannels, sportsAddon, type Channel, type SportsItem } from './sports';
import { useLive } from './useLive';
import { Watch, type Picked } from './Watch';
import { useMySports } from './useMySports';

/** How many versions of a channel are asked for their sources. */
const VERSIONS = 4;

/** Live sport and what is coming, for every member. */
export function SportsPage() {
  const { t } = useI18n();
  const { data: profile, isPending } = useMyProfile();
  const addons = useEnabledAddons();
  if (isPending || addons.isPending) return <Spinner className="text-accent size-8" />;
  const addon = sportsAddon(addons.data ?? []);

  return (
    <div className="flex flex-col gap-8">
      {addon ? (
        <Sports addon={addon} />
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

function Sports({ addon }: { addon: Addon }) {
  const { t } = useI18n();
  const onNow = useLive(addon);
  const [search, setSearch] = useState('');
  const [picked, setPicked] = useState<Picked | null>(null);
  const [mine, saveMine] = useMySports();
  const [picking, setPicking] = useState(false);
  const [tab, setTab] = useState<Tab | null>(null);
  const support = useMemo(() => mediaSupport(), []);

  const wanted = search.trim().toLowerCase();
  const sections = useMemo(
    () =>
      bySport(onNow.data ?? []).map((s) => ({
        ...s,
        channels: groupChannels(s.channels, support.canPlayHevc),
      })),
    [onNow.data, support],
  );
  const shown = sections
    .map((s) => ({
      ...s,
      matches: s.matches.filter((m) => m.name.toLowerCase().includes(wanted)),
      channels: s.channels.filter((c) => c.name.toLowerCase().includes(wanted)),
    }))
    .filter((s) => s.matches.length || s.channels.length);
  const nameOf = (sport: string) => {
    const key = SPORT_NAMES[sport];
    return key ? t(key) : sport;
  };

  const close = useCallback(() => setPicked(null), []);
  const open = (m: SportsItem) =>
    setPicked({ title: m.name, poster: m.poster, ids: [m.id], match: true });

  const wantedSports = mine ?? [];
  const followed = shown.filter((s) => wantedSports.includes(s.sport) || s.sport === 'Sports');
  const live = followed.filter((s) => s.matches.length);
  const channels = followed.filter((s) => s.channels.length);

  const calendar = useQuery({
    queryKey: ['sports', 'calendar', [...wantedSports].sort()],
    queryFn: ({ signal }) => fetchFixtures(wantedSports, signal),
    enabled: wantedSports.length > 0,
    staleTime: 10 * 60_000,
    retry: 1,
  });
  const coming = (calendar.data ?? []).filter((f) => f.name.toLowerCase().includes(wanted));
  // Until one is picked: what is on now, or else what comes next.
  const open_ = tab ?? (onNow.isPending || live.length ? 'live' : 'coming');

  const options = [...new Set([...Object.keys(COMPETITIONS), ...sections.map((s) => s.sport)])]
    .filter((sport) => sport !== 'Sports')
    .map((sport) => ({ id: sport, name: nameOf(sport) }));

  const cardsOf = (s: { matches: SportsItem[]; channels: Channel[] }) => [
    ...s.matches.map((m) => ({
      key: m.id,
      name: m.name,
      poster: m.poster,
      note: m.genres[1] ?? null,
      open: () => open(m),
    })),
    ...s.channels.map((c) => ({
      key: c.name,
      name: c.name,
      poster: c.poster,
      note: t('sports.channel'),
      open: () => setPicked({ title: c.name, poster: c.poster, ids: c.ids.slice(0, VERSIONS) }),
    })),
  ];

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
          onSave={(sports) => {
            saveMine(sports);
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
                { id: 'channels', label: t('sports.channels') },
              ]}
            />
          </div>

          {open_ === 'coming' ? (
            calendar.isPending ? (
              <Loading />
            ) : calendar.isError ? (
              <Alert tone="error">{t('error.generic')}</Alert>
            ) : coming.length ? (
              <Calendar fixtures={coming} nameOf={nameOf} />
            ) : (
              <Empty />
            )
          ) : onNow.isPending ? (
            <Loading />
          ) : onNow.isError ? (
            <Alert tone="error">{t('error.generic')}</Alert>
          ) : (open_ === 'live' ? live : channels).length === 0 ? (
            <Empty />
          ) : (
            (open_ === 'live' ? live : channels).map((s) => (
              <ScrollRow key={s.sport} title={nameOf(s.sport)}>
                {cardsOf(open_ === 'live' ? { ...s, channels: [] } : { ...s, matches: [] }).map(
                  ({ key, ...card }) => (
                    <li key={key} className={WIDE_ITEM}>
                      <Card {...card} />
                    </li>
                  ),
                )}
              </ScrollRow>
            ))
          )}
        </>
      )}

      {picked && <Watch addon={addon} picked={picked} onNow={onNow.data} onClose={close} />}
    </>
  );
}

type Tab = 'live' | 'coming' | 'channels';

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

/** A match or a channel, drawn as the wide cards of the rest of the app. */
function Card({
  name,
  poster,
  note,
  open,
}: {
  name: string;
  poster: string | null;
  note: string | null;
  open: () => void;
}) {
  return (
    <button
      type="button"
      onClick={open}
      title={name}
      className="group block w-full rounded-2xl text-left"
    >
      <div className="cp-card relative aspect-video">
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
      </div>
      <p className="mt-3 line-clamp-1 font-semibold">{name}</p>
      {note && <p className="text-muted line-clamp-1 text-sm">{note}</p>}
    </button>
  );
}
