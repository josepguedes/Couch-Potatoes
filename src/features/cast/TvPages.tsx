/**
 * What the television shows while no film is on: the app, laid out for a television. The pages
 * are made here, where the account, the lists and the sources are; the television draws them and
 * says what was chosen (public/tv.js).
 */
import { useQueries } from '@tanstack/react-query';
import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import type { NavIconName } from '@/components/NavIcons';
import { NAV_PATHS } from '@/components/navPaths';
import { useAuth } from '@/features/auth/auth-context';
import { potatoArt } from '@/components/potato';
import { useChristmas } from '@/features/christmas/christmas';
import { useIsDark, useTitleLogo } from '@/features/catalogue/titleLogo';
import { useTopTen } from '@/features/catalogue/useTopTen';
import { useKnownTitle } from '@/features/details/knownTitle';
import { certification, formatRuntime } from '@/features/details/pick';
import { inOrder, useSeasonName } from '@/features/details/seasonNames';
import { useFacts } from '@/features/details/useFacts';
import { useImdbRating } from '@/features/details/useImdbRating';
import { ICONS } from '@/features/player/iconPaths';
import { usePlayer, type PlayRequest } from '@/features/player/context';
import { usePlayTitle } from '@/features/player/usePlayTitle';
import {
  useInWatchlist,
  useMyProgress,
  useRemoveProgress,
  useToggleWatchlist,
  useWatched,
  useWatchlist,
} from '@/features/library/hooks';
import { canResume, episodeLabel, formatTime } from '@/features/library/progress';
import { formatRelease } from '@/features/upcoming/release';
import { avatarInner, AVATAR_VIEWBOX, readViewerAvatars } from '@/features/viewers/avatars';
import { useViewers } from '@/features/viewers/context';
import type { Viewer } from '@/lib/database.types';
import type { MessageKey } from '@/i18n/en';
import { TMDB_REGION, useI18n } from '@/i18n/i18n';
import { isAdminRole } from '@/features/admin/permissions';
import { useSectionStates } from '@/features/maintenance/hooks';
import { SECTIONS } from '@/features/maintenance/sections';
import type { SectionId } from '@/lib/database.types';
import { inTvApp } from '@/lib/desktop';
import { supabase } from '@/lib/supabase';
import {
  ANIMATION_GENRE,
  animeParams,
  HOME_ROWS,
  LIVE_MS,
  MOVIE_PARAMS,
  TV_PARAMS,
  useGenres,
  useMovie,
  useSeason,
  useTmdb,
  useTv as useSeries,
} from '@/lib/tmdb/hooks';
import { tmdbGet, type Params } from '@/lib/tmdb/client';
import { tmdbImage } from '@/lib/tmdb/images';
import {
  dateOf,
  isAnime,
  kindOf,
  titleOf,
  yearOf,
  type MediaKind,
  type MediaSummary,
  type MovieDetails,
  type Paged,
  type TvDetails,
} from '@/lib/tmdb/types';
import { TvSports } from '@/features/sports/TvSports';
import { TvChannels } from '@/features/tv/TvChannels';
import { useMyProfile } from '@/features/profiles/hooks';
import { episodeItem, partOf } from './episodes';
import type { TvItem, TvOpening, TvPage, TvRow, TvTab } from './protocol';
import { onTvChoice, openingOnTv, sayOnTv, showPage } from './tv';

type Section =
  'search' | 'home' | 'movies' | 'series' | 'anime' | 'sports' | 'tv' | 'later' | 'who' | 'out';
type Title = { kind: MediaKind; id: number; play: boolean };
type Place = Section | Title;

const SIDE: { at: Section; icon: NavIconName; key: MessageKey; owner?: true }[] = [
  { at: 'search', icon: 'search', key: 'nav.search' },
  { at: 'home', icon: 'home', key: 'nav.home' },
  { at: 'movies', icon: 'movies', key: 'nav.movies' },
  { at: 'series', icon: 'series', key: 'nav.series' },
  { at: 'anime', icon: 'anime', key: 'nav.anime' },
  // Live video plays in the app itself: not on a television a phone is mirroring to.
  ...(inTvApp
    ? ([
        { at: 'sports', icon: 'sports', key: 'nav.sports' },
        // Live TV is for the owner's account only, for now.
        { at: 'tv', icon: 'tv', key: 'nav.tv', owner: true },
      ] as const)
    : []),
  { at: 'later', icon: 'later', key: 'nav.library' },
  // On a phone's television the account is the phone's.
  ...(inTvApp
    ? ([
        { at: 'who', icon: 'user', key: 'viewers.switchShort' },
        { at: 'out', icon: 'out', key: 'cast.leave' },
      ] as const)
    : []),
];

/** Sends the page whenever something in it changes, and hears what is chosen on it. */
function usePage(page: TvPage | null, onChoice: (act: string) => void) {
  const text = page && JSON.stringify(page);
  useEffect(() => {
    if (text) showPage(JSON.parse(text) as TvPage);
  }, [text]);
  const choose = useEffectEvent(onChoice);
  useEffect(() => onTvChoice((act) => choose(act)), []);
}

const DOT = '\u2002·\u2002';
const drawing = (svg: string) => `data:image/svg+xml,${encodeURIComponent(svg)}`;

/** `request`: what is being played, or about to be. */
export default function TvPages({ request }: { request: PlayRequest | null }) {
  return (
    <>
      <Pages playing={request !== null} />
      {request && <Opening request={request} />}
    </>
  );
}

/** While a film opens: its scene and its name. Nothing covers the page once it is over with. */
function Opening({ request: r }: { request: PlayRequest }) {
  const name = useName(r.kind, r.tmdbId, r.title);
  const ep =
    r.season != null && r.episode != null ? { season: r.season, episode: r.episode } : null;
  const text = JSON.stringify({
    ...name,
    id: `${r.kind}${r.tmdbId}:${r.season}:${r.episode}`,
    sub: ep ? episodeLabel(ep) : undefined,
    image: r.backdrop ?? undefined,
  });
  useEffect(() => openingOnTv(JSON.parse(text) as TvOpening), [text]);
  useEffect(() => () => openingOnTv(null), []);
  return null;
}

function Pages({ playing }: { playing: boolean }) {
  /** Where the viewer is, and what is behind: "back" goes there. */
  const [places, setPlaces] = useState<Place[]>(['home']);
  const [typed, setTyped] = useState('');
  const { close } = usePlayer();
  const { viewers, needsPick } = useViewers();
  const role = useMyProfile().data?.role;
  const owner = role === 'owner';
  const states = useSectionStates().data;
  const hear = useEffectEvent((act: string) => {
    const [what, a = '', b] = act.split(':');
    // While a film is on, "back" on the television's own remote ends it.
    if (what === 'stop') close();
    else if (what === 'back') {
      // Still looking for a source: only that is given up on.
      if (playing) return close();
      setPlaces((p) => (p.length > 1 ? p.slice(0, -1) : ['home']));
    } else if (what === 'side') setPlaces([a as Section]);
    else if ((what === 'title' || what === 'watch') && (a === 'movie' || a === 'tv'))
      setPlaces((p) => {
        const to: Title = { kind: a, id: Number(b), play: what === 'watch' };
        const last = p.at(-1);
        // Pressed twice before the page came.
        return typeof last === 'object' && last.kind === to.kind && last.id === to.id
          ? p
          : [...p, to];
      });
  });
  useEffect(() => onTvChoice((act) => hear(act)), []);

  const at = places.at(-1)!;
  if (inTvApp && ((needsPick && viewers.length > 1) || at === 'who'))
    return <Who onDone={() => setPlaces(['home'])} />;
  // A section under maintenance is kept from everyone but admins, and given back live.
  const kept = SECTIONS.find((x) => x.id === at && states?.[x.id] === 'maintenance');
  if (kept && !isAdminRole(role))
    return (
      <MaintenanceTv
        section={kept.id}
        open={SECTIONS.filter((x) => states?.[x.id] !== 'maintenance').map((x) => x.id)}
      />
    );
  if (typeof at === 'object') return <TitleAt key={`${at.kind}${at.id}`} place={at} />;
  if (at === 'search') return <Search typed={typed} onType={setTyped} />;
  if (at === 'later') return <Later />;
  if (at === 'sports') return <TvSports usePageOf={useSportsPage} />;
  if (at === 'tv') return owner ? <TvChannels usePageOf={useTvPage} /> : <Home />;
  if (at === 'out') return <Out />;
  if (at === 'home' || at === 'who') return <Home />;
  return <Browse key={at} section={at} />;
}

const stars = (m: MediaSummary) => (m.vote_average > 0 ? `★ ${m.vote_average.toFixed(1)}` : '');
const poster = (m: MediaSummary, kind: MediaKind): TvItem => ({
  text: titleOf(m),
  sub: [yearOf(m), stars(m)].filter(Boolean).join(' · '),
  image: tmdbImage(m.poster_path, 'w342'),
  act: `title:${kind}:${m.id}`,
});
const full = (rows: TvRow[]) => rows.filter((r) => r.items.length > 0);

/** The bar on the side, as in the app on a computer: who is watching is at the bottom. */
function useSide(at: Section | null): Pick<TvPage, 'side' | 'mark'> {
  const { t } = useI18n();
  const { active } = useViewers();
  const faceOf = useFaces();
  const christmas = useChristmas();
  const mark = useMemo(() => {
    if (!christmas) return undefined;
    const art = potatoArt(true);
    return drawing(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${art.viewBox}">${art.inner}</svg>`,
    );
  }, [christmas]);
  const owner = useMyProfile().data?.role === 'owner';
  const side = SIDE.filter((s) => !s.owner || owner).map((s): TvTab => {
    const face = s.at === 'who' && active;
    return {
      ...(face ? { image: faceOf(active) } : { icon: NAV_PATHS[s.icon] }),
      text: face ? active.name : t(s.key),
      on: s.at === at,
      home: s.at === 'home',
      foot: s.at === 'who' || s.at === 'out',
      act: `side:${s.at}`,
    };
  });
  return { side, mark };
}

/** A page of the bar on the side; until it is known (null), its shape. */
function useSection(at: Section, page: Omit<TvPage, 'id' | 'back' | 'side'> | null) {
  const { t } = useI18n();
  const side = useSide(at);
  usePage(
    {
      ...(page ?? {
        look: at === 'later' ? undefined : 'hero',
        title: t(SIDE.find((s) => s.at === at)!.key),
        loading: true,
        rows: [],
      }),
      ...side,
      id: at,
      back: at !== 'home',
    },
    () => {},
  );
}

const useSportsPage = (page: Parameters<typeof useSection>[1]) => useSection('sports', page);
const useTvPage = (page: Parameters<typeof useSection>[1]) => useSection('tv', page);

/** A section whose lists are still on their way. */
function Coming({ at }: { at: Section }) {
  useSection(at, null);
  return null;
}

/** The name of a title in its own lettering, or in ours when it has none. */
function useName(kind: MediaKind, id: number, title: string) {
  const { lang } = useI18n();
  const logo = useTitleLogo(kind, id, lang);
  const src = logo ? `https://image.tmdb.org/t/p/w500${logo.file_path}` : undefined;
  const dark = useIsDark(src?.replace('/w500/', '/w92/'));
  if (logo === undefined || (src && dark === undefined)) return { title, naming: true };
  return { title, ...(src ? { logo: src, dark } : {}) };
}

/** A section that opens with one title filling the screen, and rows under it. */
function Shelf({
  at,
  hero,
  kind,
  rows,
}: {
  at: Section;
  hero: MediaSummary;
  kind: MediaKind;
  rows: TvRow[];
}) {
  const { t } = useI18n();
  const name = useName(kind, hero.id, titleOf(hero));
  useSection(at, {
    look: 'hero',
    ...name,
    meta: [t(kind === 'movie' ? 'catalogue.movie' : 'catalogue.series'), yearOf(hero), stars(hero)]
      .filter(Boolean)
      .join(DOT),
    about: hero.overview,
    image: tmdbImage(hero.backdrop_path, 'w1280'),
    rows: [
      {
        name: '',
        shape: 'button',
        items: [
          { text: t('play.watch'), icon: ICONS.play, main: true, act: `watch:${kind}:${hero.id}` },
          { text: t('home.moreInfo'), icon: ICONS.info, act: `title:${kind}:${hero.id}` },
        ],
      },
      ...rows,
    ],
  });
  return null;
}

/** The lists did not come: most likely there is no connection. */
function Broken({ at, onRetry }: { at: Section; onRetry: () => void }) {
  const { t } = useI18n();
  useSection(at, {
    title: t('error.network'),
    rows: [{ name: '', shape: 'button', items: [{ text: t('common.retry'), act: 'retry' }] }],
  });
  const retry = useEffectEvent(onRetry);
  useEffect(() => onTvChoice((act) => act === 'retry' && retry()), []);
  return null;
}

const listQuery = (lang: 'pt' | 'en', path: string, params: Params = {}) => ({
  queryKey: ['tmdb', lang, path, params],
  queryFn: ({ signal }: { signal: AbortSignal }) =>
    tmdbGet<Paged<MediaSummary>>(path, lang, params, signal),
  staleTime: LIVE_MS,
});

/** One of the first titles of a list, another one each time the app is opened. */
const nth = Math.floor(Math.random() * 5);
function heroOf(list: MediaSummary[] | undefined): MediaSummary | undefined {
  const good = (list ?? []).filter((m) => m.backdrop_path && m.overview && !isAnime(m));
  return good[nth] ?? good[0] ?? list?.find((m) => m.backdrop_path);
}

/** Watched lately and kept for later, with what is needed to show them. */
function useMine() {
  const { t, lang } = useI18n();
  const progress = useMyProgress();
  const saved = useWatchlist();
  const mine = [
    ...(progress.data ?? []).slice(0, 12).map((p) => ({ kind: p.media_type, id: p.tmdb_id, p })),
    ...(saved.data ?? []).slice(0, 30).map((w) => ({ kind: w.media_type, id: w.tmdb_id, p: null })),
  ];
  // The same title may be in both: asked for once.
  const places = [...new Map(mine.map((m) => [`${m.kind}/${m.id}`, m])).entries()];
  const details = useQueries({
    queries: places.map(([path, m]) => {
      const params = m.kind === 'movie' ? MOVIE_PARAMS : TV_PARAMS;
      return {
        queryKey: ['tmdb', lang, path, params],
        queryFn: ({ signal }: { signal: AbortSignal }) =>
          tmdbGet<MovieDetails | TvDetails>(path, lang, params, signal),
        staleTime: 60 * 60_000,
      };
    }),
  });
  const known = new Map(places.map(([path], i) => [path, details[i]?.data]));
  const going: TvItem[] = [];
  const kept: { kind: MediaKind; item: TvItem }[] = [];
  for (const m of mine) {
    const d = known.get(`${m.kind}/${m.id}`);
    if (!d) continue;
    if (!m.p) {
      kept.push({ kind: m.kind, item: poster(d, m.kind) });
      continue;
    }
    const { position_seconds: at, duration_seconds: all, season, episode } = m.p;
    const resuming = canResume(at, all);
    const ep = season != null && episode != null ? episodeLabel({ season, episode }) : '';
    going.push({
      text: titleOf(d),
      sub: [
        ep && (resuming ? ep : t('home.nextUp', { ep })),
        resuming && t('home.minutesLeft', { n: Math.max(1, Math.round((all - at) / 60)) }),
      ]
        .filter(Boolean)
        .join(' · '),
      image: tmdbImage(d.backdrop_path ?? d.poster_path, 'w780'),
      done: resuming ? at / all : undefined,
      act: `title:${m.kind}:${m.id}`,
    });
  }
  return { going, kept, waiting: progress.isPending || saved.isPending };
}

/** As on a computer: what was being watched, today's best, what is popular, what is coming. */
const POPULAR = [
  { id: 'now', key: 'home.nowPlaying' },
  { id: 'series', key: 'home.popularSeries' },
  { id: 'anime', key: 'home.anime' },
] as const;
const rowOf = (id: string) => HOME_ROWS.find((r) => r.id === id)!;

function Home() {
  const { t, lang } = useI18n();
  const { going, kept, waiting } = useMine();
  const films = useTopTen('movie').list;
  const series = useTopTen('tv').list;
  const [trending, coming, ...popular] = useQueries({
    queries: ['trending', 'upcoming', ...POPULAR.map((p) => p.id)].map((id) =>
      listQuery(lang, rowOf(id).path, rowOf(id).params),
    ),
  });
  const hero = heroOf(trending?.data?.results.filter((m) => m.media_type !== 'person'));
  const top = (kind: MediaKind, list: MediaSummary[]): TvRow => ({
    name: t(kind === 'movie' ? 'home.top10Movies' : 'home.top10Series'),
    shape: 'rank',
    items: list.map((m) => poster(m, kind)),
  });
  const rows = full([
    { name: t('home.continueWatching'), shape: 'scene', items: going },
    top('movie', films),
    top('tv', series),
    { name: t('watchlist.add'), shape: 'poster', items: kept.map((k) => k.item) },
    ...POPULAR.map((p, i): TvRow => ({
      name: t(p.key),
      shape: 'poster',
      items: (popular[i]?.data?.results ?? [])
        .filter((m) => p.id === 'anime' || !isAnime(m))
        .map((m) => poster(m, kindOf(m, rowOf(p.id).kind))),
    })),
    {
      name: t('home.upcoming'),
      shape: 'scene',
      items: (coming?.data?.results ?? [])
        .filter((m) => m.backdrop_path)
        .map((m) => ({
          text: titleOf(m),
          sub: formatRelease(dateOf(m), lang),
          image: tmdbImage(m.backdrop_path, 'w780'),
          act: `title:movie:${m.id}`,
        })),
    },
  ]);
  if (hero && !waiting)
    return <Shelf at="home" hero={hero} kind={kindOf(hero, 'movie')} rows={rows} />;
  if (trending?.isError)
    return (
      <Broken
        at="home"
        onRetry={() => [trending, coming, ...popular].forEach((l) => void l?.refetch())}
      />
    );
  return <Coming at="home" />;
}

/** Films, series or anime: what is popular, then a row for each kind of story. */
function Browse({ section }: { section: 'movies' | 'series' | 'anime' }) {
  const { t, lang } = useI18n();
  const kind: MediaKind = section === 'movies' ? 'movie' : 'tv';
  const anime = section === 'anime';
  const genres = useGenres(kind).genres.filter((g) => g.id !== ANIMATION_GENRE);
  const of = (genre: number | null): Params => ({
    ...(anime ? animeParams(genre) : { with_genres: genre }),
    sort_by: 'popularity.desc',
    'vote_count.gte': 50,
  });
  const wanted: { name: string; kind: MediaKind; params: Params }[] = [
    { name: t('home.popular'), kind, params: of(null) },
    ...(anime
      ? [
          {
            name: t('anime.films'),
            kind: 'movie' as const,
            params: { ...animeParams(), sort_by: 'popularity.desc', 'vote_count.gte': 100 },
          },
        ]
      : []),
    ...genres.map((g) => ({ name: g.name, kind, params: of(g.id) })),
  ];
  const lists = useQueries({
    queries: wanted.map((w) => listQuery(lang, `discover/${w.kind}`, w.params)),
  });
  const hero = heroOf(lists[0]?.data?.results);
  if (hero)
    return (
      <Shelf
        at={section}
        hero={hero}
        kind={kind}
        rows={wanted
          .map((w, i): TvRow => ({
            name: w.name,
            shape: 'poster',
            items: (lists[i]?.data?.results ?? [])
              .filter((m) => anime || !isAnime(m))
              .map((m) => poster(m, w.kind)),
          }))
          .filter((r) => r.items.length > 3)}
      />
    );
  if (lists[0]?.isError)
    return <Broken at={section} onRetry={() => lists.forEach((l) => void l.refetch())} />;
  return <Coming at={section} />;
}

function Later() {
  const { t } = useI18n();
  const { going, kept, waiting } = useMine();
  const of = (kind: MediaKind) => kept.filter((k) => k.kind === kind).map((k) => k.item);
  const rows = full([
    { name: t('home.continueWatching'), shape: 'scene', items: going },
    { name: t('nav.movies'), shape: 'poster', items: of('movie') },
    { name: t('nav.series'), shape: 'poster', items: of('tv') },
  ]);
  useSection(
    'later',
    waiting
      ? null
      : {
          title: t('nav.library'),
          about: rows.length ? undefined : t('cast.nothingKept'),
          rows: rows.length
            ? rows
            : [
                {
                  name: '',
                  shape: 'button',
                  items: [{ text: t('nav.home'), act: 'side:home' }],
                },
              ],
        },
  );
  return null;
}

const KEYS = ['abcdefghij', 'klmnopqrst', 'uvwxyz0123', '456789'];

function Search({ typed, onType }: { typed: string; onType: (text: string) => void }) {
  const { t } = useI18n();
  // Asked once the letters stop coming.
  const [asked, setAsked] = useState(typed);
  useEffect(() => {
    const id = setTimeout(() => setAsked(typed.trim()), 450);
    return () => clearTimeout(id);
  }, [typed]);
  const found = useTmdb<Paged<MediaSummary>>(asked.length > 1 ? 'search/multi' : null, {
    query: asked,
  });
  const trending = useTmdb<Paged<MediaSummary>>('trending/all/week');
  const items = (asked.length > 1 ? found.data?.results : trending.data?.results) ?? [];
  const posters = items
    .filter((m) => m.media_type !== 'person' && m.poster_path)
    .map((m) => poster(m, kindOf(m, 'movie')));
  const nothing = asked.length > 1 && found.data && !posters.length;
  useSection('search', {
    title: typed ? `${typed}|` : t('nav.search'),
    meta: nothing ? t('search.noResults', { q: asked }) : t('search.placeholder'),
    rows: [
      ...KEYS.map((line, i): TvRow => ({
        name: '',
        shape: 'button',
        small: true,
        join: i > 0,
        items: [
          ...[...line].map((c) => ({ text: c, act: `type:${c}` })),
          ...(i === KEYS.length - 1
            ? [
                { text: t('cast.space'), act: 'type: ' },
                { text: '⌫', act: 'erase' },
                { text: t('cast.clear'), act: 'clear' },
              ]
            : []),
        ],
      })),
      ...full([
        {
          name: asked.length > 1 ? t('cast.results') : t('search.trending'),
          key: `found:${asked}`,
          shape: 'poster',
          items: posters,
        },
      ]),
    ],
  });
  const press = useEffectEvent((act: string) => {
    if (act.startsWith('type:')) onType((typed + act.slice(5)).slice(0, 40).trimStart());
    else if (act === 'erase') onType(typed.slice(0, -1));
    else if (act === 'clear') onType('');
  });
  useEffect(() => onTvChoice((act) => press(act)), []);
  return null;
}

/** The face each viewer chose, or their letter. */
function useFaces(): (v: Viewer) => string {
  const { user } = useAuth();
  const avatars = readViewerAvatars(user?.user_metadata);
  return ({ id, name }) => {
    const avatar = avatars[id];
    const letter = (name.match(/[\p{L}\p{N}]/u)?.[0] ?? '?').toUpperCase();
    return drawing(
      avatar
        ? `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${AVATAR_VIEWBOX}">${avatarInner(avatar)}</svg>`
        : `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><rect width="96" height="96" fill="#35302b"/><text x="48" y="64" font-size="46" font-family="sans-serif" font-weight="600" text-anchor="middle" fill="#f5b544">${letter}</text></svg>`,
    );
  };
}

/** "Who's watching?" */
function Who({ onDone }: { onDone: () => void }) {
  const { t } = useI18n();
  const { viewers, active, pick } = useViewers();
  const faceOf = useFaces();
  usePage(
    {
      id: 'who',
      look: 'who',
      title: t('viewers.title'),
      back: false,
      rows: [
        {
          name: '',
          shape: 'face',
          from: Math.max(
            0,
            viewers.findIndex((v) => v.id === active?.id),
          ),
          items: viewers.map((v) => ({
            text: v.name,
            image: faceOf(v),
            on: v.id === active?.id,
            act: `who:${v.id}`,
          })),
        },
      ],
    },
    (act) => {
      if (!act.startsWith('who:')) return;
      pick(act.slice(4));
      onDone();
    },
  );
  return null;
}

/** In place of a section under maintenance: the notice, and the sections that are open. */
function MaintenanceTv({ section, open }: { section: SectionId; open: SectionId[] }) {
  const { t } = useI18n();
  const label = SECTIONS.find((s) => s.id === section)!.label;
  useSection(section, {
    title: t('maintenance.title', { section: t(label) }),
    about: t('maintenance.about'),
    rows: [
      {
        name: '',
        shape: 'button',
        items: SECTIONS.filter((s) => open.includes(s.id)).map((s) => ({
          text: t(s.label),
          act: `side:${s.id}`,
        })),
      },
    ],
  });
  return null;
}

function Out() {
  const { t } = useI18n();
  useSection('out', {
    title: t('auth.signOut'),
    about: t('cast.leaveHint'),
    rows: [
      {
        name: '',
        shape: 'button',
        items: [
          { text: t('cast.cancel'), act: 'side:home' },
          { text: t('auth.signOut'), act: 'signOut' },
        ],
      },
    ],
  });
  useEffect(
    () =>
      onTvChoice((act) => {
        // Opened again from the start: nothing of the account stays in the page.
        if (act === 'signOut')
          void supabase.auth.signOut({ scope: 'local' }).finally(() => location.reload());
      }),
    [],
  );
  return null;
}

function TitleAt({ place }: { place: Title }) {
  const { t } = useI18n();
  const movie = useMovie(place.kind === 'movie' ? place.id : null);
  const series = useSeries(place.kind === 'tv' ? place.id : null);
  const asked = place.kind === 'movie' ? movie : series;
  const problem = asked.isError ? t('error.network') : null;
  useEffect(() => {
    if (problem) sayOnTv(problem);
  }, [problem]);
  return asked.data ? (
    <TitlePage details={asked.data} kind={place.kind} playNow={place.play} />
  ) : (
    <TitleComing kind={place.kind} id={place.id} />
  );
}

/** Opened at once, with what the lists already know of it. */
function TitleComing({ kind, id }: { kind: MediaKind; id: number }) {
  const known = useKnownTitle(kind, id);
  const side = useSide(null);
  usePage(
    {
      ...side,
      id: `${kind}${id}`,
      look: 'title',
      title: known ? titleOf(known) : '',
      naming: true,
      meta: known ? [stars(known), yearOf(known)].filter(Boolean).join(DOT) : undefined,
      about: known?.overview,
      image: tmdbImage(known?.backdrop_path, 'w1280'),
      back: true,
      loading: true,
      rows: [],
    },
    () => {},
  );
  return null;
}

type Part = 'episodes' | 'about' | 'similar';

function TitlePage({
  details,
  kind,
  playNow,
}: {
  details: MovieDetails | TvDetails;
  kind: MediaKind;
  /** Opened with "watch": the film starts by itself, and this is what is behind it. */
  playNow: boolean;
}) {
  const { t, lang } = useI18n();
  const nameOf = useSeasonName();
  const name = useName(kind, details.id, titleOf(details));
  const side = useSide(null);
  const watched = useWatched(details.id, kind);
  const forget = useRemoveProgress();
  const p = usePlayTitle(details, kind);
  const kept = useInWatchlist(details.id, kind);
  const keep = useToggleWatchlist();
  const facts = useFacts(details, kind);
  const imdb = useImdbRating(
    (details as MovieDetails).imdb_id ?? details.external_ids?.imdb_id,
  )?.rating;
  const tv = kind === 'tv' ? (details as TvDetails) : null;
  const seasons = tv ? inOrder(tv.seasons) : [];
  const [open, setOpen] = useState<Part | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [partPicked, setPart] = useState<number | null>(null);
  const season = picked ?? p.target?.season ?? seasons[0]?.season_number ?? null;
  const episodes = useSeason(details.id, tv ? season : null).data?.episodes ?? [];
  const playable = p.canPlay && !p.unreleased && !p.unavailable;
  const ep = p.target ? episodeLabel(p.target) : '';
  const seen = !tv && watched.isSeen();

  const begun = useRef(!playNow);
  const begin = useEffectEvent(() => p.start(p.target, p.resumeAt));
  useEffect(() => {
    if (begun.current || !playable) return;
    begun.current = true;
    begin();
  }, [playable]);

  const first: TvItem[] = [];
  if (playable)
    first.push({
      text: t(p.resumeAt ? 'play.continue' : 'play.watch'),
      sub: [ep, p.resumeAt ? formatTime(p.resumeAt) : ''].filter(Boolean).join(' · '),
      icon: ICONS.play,
      main: true,
      act: p.resumeAt ? 'resume' : 'start',
    });
  if (playable && p.resumeAt)
    first.push({ text: t('cast.fromStart'), icon: ICONS.restart, round: true, act: 'start' });
  first.push({
    text: t(kept ? 'watchlist.saved' : 'watchlist.add'),
    icon: kept ? ICONS.check : ICONS.plus,
    round: true,
    on: kept,
    act: 'keep',
  });
  if (!tv)
    first.push({
      text: t(seen ? 'watched.done' : 'watched.mark'),
      icon: ICONS.eye,
      round: true,
      on: seen,
      act: 'seen',
    });
  if (!inTvApp) first.push({ text: t('player.back'), icon: ICONS.back, round: true, act: 'back' });

  /** Who is in it, and what there is to know. */
  const cast = tv ? tv.aggregate_credits?.cast : (details as MovieDetails).credits?.cast;
  const about = full([
    {
      name: t('details.cast'),
      shape: 'cast',
      items: (cast ?? []).slice(0, 20).map((c) => ({
        text: c.name,
        sub: c.character ?? c.roles?.[0]?.character,
        image: tmdbImage(c.profile_path, 'w185'),
        act: '',
      })),
    },
    {
      name: t('details.info'),
      shape: 'fact',
      items: facts.map((f) => ({ text: f.value, sub: f.label, act: '' })),
    },
  ]);
  const similar: TvItem[] = (details.recommendations?.results ?? [])
    .filter((m) => m.poster_path)
    .map((m) => poster(m, kindOf(m, kind)));

  /** The episodes of the season open, four in a line. */
  const browser = (): TvRow[] => {
    const here = season === p.target?.season ? p.target.episode : null;
    const { shown, row: parts } = partOf(episodes, partPicked, here);
    const rows: TvRow[] = [];
    if (seasons.length > 1)
      rows.push({
        name: '',
        key: 'seasons',
        shape: 'seg',
        join: true,
        from: Math.max(
          0,
          seasons.findIndex((s) => s.season_number === season),
        ),
        items: seasons.map((s) => ({
          text: nameOf(s),
          on: s.season_number === season,
          act: `season:${s.season_number}`,
        })),
      });
    if (parts) rows.push({ ...parts, join: true });
    const items = shown.map((e): TvItem => {
      const item = episodeItem(e, episodes, {
        lang,
        picture: tmdbImage(details.backdrop_path, 'w500'),
        seen: watched.isSeen(e.season_number, e.episode_number),
        act: 'play',
      });
      const resume = e.episode_number === here && p.resumeAt && p.progress;
      return {
        ...item,
        act: playable ? item.act : '',
        // The first one of a series never opened is not "next".
        badge:
          e.episode_number === here && p.progress
            ? t(resume ? 'play.continue' : 'details.upNext')
            : undefined,
        done: resume ? p.resumeAt / resume.duration_seconds : undefined,
      };
    });
    const summary = seasons.find((s) => s.season_number === season);
    for (let i = 0; i < items.length; i += 4)
      rows.push({
        // Chosen right above, when there is more than one.
        name: i || !summary || seasons.length > 1 ? '' : nameOf(summary),
        note: i
          ? undefined
          : t('details.seenOf', {
              n: episodes.filter((e) => watched.isSeen(e.season_number, e.episode_number)).length,
              total: episodes.length,
            }),
        key: `episodes${season}:${partPicked}:${i}`,
        shape: 'grid',
        join: i === 0,
        // Where it was left.
        from: Math.max(
          0,
          shown.slice(i, i + 4).findIndex((e) => e.episode_number === here),
        ),
        items: items.slice(i, i + 4),
      });
    return rows;
  };

  const rows: TvRow[] = [{ name: '', key: 'first', shape: 'button', items: first }];
  if (tv) {
    const parts: [Part, MessageKey][] = [];
    if (seasons.length) parts.push(['episodes', 'details.episodes']);
    if (about.length) parts.push(['about', 'details.info']);
    if (similar.length) parts.push(['similar', 'details.similar']);
    const on = open ?? parts[0]?.[0];
    if (parts.length)
      rows.push({
        name: '',
        key: 'tabs',
        shape: 'tabs',
        items: parts.map(([id, key]) => ({ text: t(key), on: id === on, act: `open:${id}` })),
      });
    if (on === 'episodes') rows.push(...browser());
    else if (on === 'about') rows.push(...about);
    else if (on === 'similar')
      rows.push({ name: '', key: 'similar', shape: 'poster', join: true, items: similar });
  } else
    rows.push(
      ...about,
      ...full([{ name: t('details.recommendations'), shape: 'poster', items: similar }]),
    );

  usePage(
    {
      id: `${kind}${details.id}`,
      look: 'title',
      ...side,
      ...name,
      meta: [
        imdb ? `★ ${imdb.toFixed(1)} IMDb` : stars(details),
        yearOf(details),
        tv
          ? t('details.seasonCount', { n: tv.number_of_seasons })
          : formatRuntime((details as MovieDetails).runtime),
        details.genres
          .slice(0, 3)
          .map((g) => g.name)
          .join(', '),
        p.unreleased || p.unavailable ? t('cast.cantPlay') : '',
      ]
        .filter(Boolean)
        .join(DOT),
      age: certification(details, TMDB_REGION) ?? undefined,
      about: details.overview || t('details.noOverview'),
      image: tmdbImage(details.backdrop_path, 'w1280'),
      back: true,
      rows,
    },
    (act) => {
      const [what, a, b] = act.split(':');
      if (what === 'open') setOpen(a as Part);
      else if (what === 'season') {
        setPicked(Number(a));
        setPart(null);
      } else if (what === 'part') setPart(Number(a));
      else if (what === 'keep') keep.mutate({ tmdbId: details.id, mediaType: kind, add: !kept });
      else if (what === 'seen') {
        watched.setSeen(!seen);
        // Seen is no longer something to continue.
        if (!seen && p.progress) forget.mutate({ tmdbId: details.id, mediaType: 'movie' });
      } else if (what === 'resume') p.start(p.target, p.resumeAt);
      else if (what === 'start') p.start(p.target);
      else if (what === 'play') {
        const here = Number(a) === p.target?.season && Number(b) === p.target?.episode;
        p.start({ season: Number(a), episode: Number(b) }, here ? p.resumeAt : 0);
      }
    },
  );
  return null;
}
