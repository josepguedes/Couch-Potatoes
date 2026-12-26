/**
 * What the television shows while no film is on: the app, laid out for a television. The pages
 * are made here, where the account, the lists and the sources are; the television draws them and
 * says what was chosen (public/tv.js).
 */
import { useQueries } from '@tanstack/react-query';
import { useEffect, useEffectEvent, useState } from 'react';
import { usePlayer } from '@/features/player/context';
import { usePlayTitle } from '@/features/player/usePlayTitle';
import { useMyProgress, useWatchlist } from '@/features/library/hooks';
import { canResume, episodeLabel, formatTime } from '@/features/library/progress';
import { isUnreleased } from '@/features/upcoming/release';
import { useI18n } from '@/i18n/i18n';
import {
  HOME_ROWS,
  LIVE_MS,
  MOVIE_PARAMS,
  TV_PARAMS,
  useMovie,
  useSeason,
  useTv as useSeries,
} from '@/lib/tmdb/hooks';
import { tmdbGet } from '@/lib/tmdb/client';
import { tmdbImage } from '@/lib/tmdb/images';
import {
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
import type { TvPage, TvRow } from './protocol';
import { onTvChoice, showPage } from './tv';

type Place = { kind: MediaKind; id: number };

/** Sends the page whenever something in it changes, and hears what is chosen on it. */
function usePage(page: TvPage | null, onChoice: (act: string) => void) {
  const text = page && JSON.stringify(page);
  useEffect(() => {
    if (text) showPage(JSON.parse(text) as TvPage);
  }, [text]);
  const choose = useEffectEvent(onChoice);
  useEffect(() => onTvChoice((act) => choose(act)), []);
}

export default function TvPages() {
  const [place, setPlace] = useState<Place | null>(null);
  const { close } = usePlayer();
  // While a film is on, "back" on the television's own remote ends it.
  const stop = useEffectEvent(close);
  useEffect(() => onTvChoice((act) => act === 'stop' && stop()), []);
  return place ? (
    <Title key={`${place.kind}${place.id}`} place={place} onBack={() => setPlace(null)} />
  ) : (
    <Home onOpen={setPlace} />
  );
}

const poster = (m: MediaSummary, kind: MediaKind) => ({
  text: titleOf(m),
  image: tmdbImage(m.poster_path, 'w342'),
  act: `title:${kind}:${m.id}`,
});

function Home({ onOpen }: { onOpen: (p: Place) => void }) {
  const { t, lang } = useI18n();
  const progress = useMyProgress().data;
  const saved = useWatchlist().data;
  const lists = useQueries({
    queries: HOME_ROWS.map((r) => ({
      queryKey: ['tmdb', lang, r.path, r.params ?? {}],
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        tmdbGet<Paged<MediaSummary>>(r.path, lang, r.params, signal),
      staleTime: LIVE_MS,
    })),
  });
  const mine = [
    ...(progress ?? []).slice(0, 12).map((p) => ({ kind: p.media_type, id: p.tmdb_id, p })),
    ...(saved ?? []).slice(0, 20).map((w) => ({ kind: w.media_type, id: w.tmdb_id, p: null })),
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

  const going: TvRow['items'] = [];
  const kept: TvRow['items'] = [];
  for (const m of mine) {
    const d = known.get(`${m.kind}/${m.id}`);
    if (!d) continue;
    if (!m.p) kept.push(poster(d, m.kind));
    else
      going.push({
        text: titleOf(d),
        sub:
          m.p.season != null && m.p.episode != null
            ? episodeLabel({ season: m.p.season, episode: m.p.episode })
            : undefined,
        image: tmdbImage(d.backdrop_path ?? d.poster_path, 'w780'),
        done: canResume(m.p.position_seconds, m.p.duration_seconds)
          ? m.p.position_seconds / m.p.duration_seconds
          : undefined,
        act: `title:${m.kind}:${m.id}`,
      });
  }
  const rows: TvRow[] = [
    { name: t('home.continueWatching'), shape: 'wide' as const, items: going },
    { name: t('nav.library'), shape: 'poster' as const, items: kept },
    ...HOME_ROWS.map((r, i) => ({
      name: t(r.titleKey),
      shape: 'poster' as const,
      items: (lists[i]?.data?.results ?? [])
        .filter((m) => m.media_type !== 'person' && (r.id.startsWith('anime') || !isAnime(m)))
        .map((m) => poster(m, kindOf(m, r.kind))),
    })),
  ].filter((r) => r.items.length > 0);

  usePage(rows.length ? { id: 'home', title: '', back: false, rows } : null, (act) => {
    const [what, kind, id] = act.split(':');
    if (what === 'title' && (kind === 'movie' || kind === 'tv')) onOpen({ kind, id: Number(id) });
  });
  return null;
}

function Title({ place, onBack }: { place: Place; onBack: () => void }) {
  const movie = useMovie(place.kind === 'movie' ? place.id : null);
  const series = useSeries(place.kind === 'tv' ? place.id : null);
  const details = movie.data ?? series.data;
  return details ? <TitlePage details={details} kind={place.kind} onBack={onBack} /> : null;
}

function TitlePage({
  details,
  kind,
  onBack,
}: {
  details: MovieDetails | TvDetails;
  kind: MediaKind;
  onBack: () => void;
}) {
  const { t } = useI18n();
  const p = usePlayTitle(details, kind);
  const seasons =
    kind === 'tv' ? (details as TvDetails).seasons.filter((s) => s.season_number > 0) : [];
  const [picked, setPicked] = useState<number | null>(null);
  const season = picked ?? p.target?.season ?? null;
  const episodes = useSeason(details.id, kind === 'tv' ? season : null).data?.episodes ?? [];
  const playable = p.canPlay && !p.unreleased && !p.unavailable;
  const ep = p.target ? episodeLabel(p.target) : '';

  const first: TvRow['items'] = [];
  if (playable && p.resumeAt)
    first.push({
      text: `${t('play.continue')} ${ep} · ${formatTime(p.resumeAt)}`,
      act: 'resume',
    });
  if (playable)
    first.push({
      text: p.resumeAt ? t('cast.fromStart') : `${t('player.play')} ${ep}`.trim(),
      act: 'start',
    });
  first.push({ text: t('player.back'), act: 'back' });

  const rows: TvRow[] = [{ name: '', shape: 'button', items: first }];
  if (playable && seasons.length > 1)
    rows.push({
      name: '',
      shape: 'button',
      items: seasons.map((s) => ({
        text: s.name,
        on: s.season_number === season,
        act: `season:${s.season_number}`,
      })),
    });
  if (playable && episodes.length)
    rows.push({
      name: t('details.episodes'),
      shape: 'wide',
      items: episodes
        .filter((e) => !e.air_date || !isUnreleased(e.air_date))
        .map((e) => ({
          text: `${e.episode_number}. ${e.name}`,
          image: tmdbImage(e.still_path ?? details.backdrop_path, 'w780'),
          act: `play:${e.season_number}:${e.episode_number}`,
        })),
    });

  usePage(
    {
      id: `${kind}${details.id}`,
      title: titleOf(details),
      meta: [
        yearOf(details),
        details.vote_average ? `★ ${details.vote_average.toFixed(1)}` : '',
        playable ? '' : t('cast.cantPlay'),
      ]
        .filter(Boolean)
        .join('  ·  '),
      about: details.overview,
      image: tmdbImage(details.backdrop_path, 'w1280'),
      back: true,
      rows,
    },
    (act) => {
      const [what, a, b] = act.split(':');
      if (what === 'back') onBack();
      else if (what === 'season') setPicked(Number(a));
      else if (what === 'resume') p.start(p.target, p.resumeAt);
      else if (what === 'start') p.start(p.target);
      else if (what === 'play') p.start({ season: Number(a), episode: Number(b) });
    },
  );
  return null;
}
