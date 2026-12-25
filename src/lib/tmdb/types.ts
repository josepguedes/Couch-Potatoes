/** The subset of TMDB response shapes the app uses. */

/** Japanese animation: it lives in the Anime section, not among the series and films. */
export const isAnime = (m: { genre_ids?: number[]; original_language?: string }): boolean =>
  m.original_language === 'ja' && Boolean(m.genre_ids?.includes(16));

export type MediaKind = 'movie' | 'tv';

export type Paged<T> = { page: number; results: T[]; total_pages: number; total_results: number };

export type MediaSummary = {
  id: number;
  media_type?: MediaKind | 'person';
  title?: string; // movie
  name?: string; // tv
  original_title?: string;
  original_name?: string;
  overview: string;
  poster_path: string | null;
  backdrop_path: string | null;
  release_date?: string; // movie
  first_air_date?: string; // tv
  vote_average: number;
  vote_count: number;
  popularity?: number;
  genre_ids?: number[];
  original_language?: string;
};

export type Genre = { id: number; name: string };

export type CastMember = {
  id: number;
  name: string;
  character?: string;
  roles?: { character: string; episode_count: number }[]; // aggregate_credits
  profile_path: string | null;
  order: number;
};

export type CrewMember = {
  id: number;
  name: string;
  job?: string; // movie credits
  jobs?: { job: string }[]; // aggregate_credits
  department?: string;
  profile_path: string | null;
};

export type Company = { id: number; name: string; logo_path: string | null };

export type Video = {
  key: string;
  site: string;
  type: string;
  official: boolean;
  name: string;
  iso_639_1: string;
  published_at?: string;
};

/** The name of a title as it is drawn on its poster. */
export type TitleLogo = {
  file_path: string;
  iso_639_1: string | null;
  aspect_ratio: number;
  vote_average: number;
};

type DetailsExtras = {
  genres: Genre[];
  tagline?: string;
  status?: string;
  homepage?: string | null;
  spoken_languages?: { iso_639_1: string; english_name: string; name: string }[];
  production_companies?: Company[];
  production_countries?: { iso_3166_1: string; name: string }[];
  videos?: { results: Video[] };
  recommendations?: Paged<MediaSummary>;
  external_ids?: { imdb_id?: string | null };
  /** Only asked for on a computer. */
  images?: { logos?: TitleLogo[] };
};

export type MovieDetails = MediaSummary &
  DetailsExtras & {
    runtime: number | null;
    imdb_id?: string | null;
    budget?: number;
    revenue?: number;
    belongs_to_collection?: { id: number; name: string } | null;
    credits?: { cast: CastMember[]; crew?: CrewMember[] };
    release_dates?: {
      results: { iso_3166_1: string; release_dates: { certification: string; type: number }[] }[];
    };
  };

export type SeasonSummary = {
  id: number;
  season_number: number;
  name: string;
  episode_count: number;
  air_date: string | null;
  poster_path: string | null;
  overview: string;
};

export type TvDetails = MediaSummary &
  DetailsExtras & {
    number_of_seasons: number;
    number_of_episodes: number;
    episode_run_time: number[];
    seasons: SeasonSummary[];
    networks?: { id: number; name: string; logo_path: string | null }[];
    aggregate_credits?: { cast: CastMember[]; crew?: CrewMember[] };
    created_by?: { id: number; name: string }[];
    last_air_date?: string | null;
    type?: string;
    content_ratings?: { results: { iso_3166_1: string; rating: string }[] };
    next_episode_to_air?: Episode | null;
    last_episode_to_air?: Episode | null;
  };

export type Episode = {
  id: number;
  episode_number: number;
  season_number: number;
  name: string;
  overview: string;
  air_date: string | null;
  runtime: number | null;
  still_path: string | null;
  vote_average: number;
};

export type SeasonDetails = SeasonSummary & { episodes: Episode[] };

export const titleOf = (m: MediaSummary) =>
  m.title ?? m.name ?? m.original_title ?? m.original_name ?? '';
export const dateOf = (m: MediaSummary) => m.release_date || m.first_air_date || '';
export const yearOf = (m: MediaSummary) => dateOf(m).slice(0, 4);
export const kindOf = (m: MediaSummary, fallback: MediaKind): MediaKind =>
  m.media_type === 'movie' || m.media_type === 'tv'
    ? m.media_type
    : m.title !== undefined
      ? 'movie'
      : fallback;

export const detailsPath = (kind: MediaKind, id: number) => `/${kind}/${id}`;
