import type { SeasonSummary } from '@/lib/tmdb/types';

/** Past this share of the runtime (or within the last 2 minutes) it counts as watched. */
export function isFinished(position: number, duration: number): boolean {
  if (!duration || duration < 60) return false;
  return position / duration >= 0.92 || duration - position <= 120;
}

/** Too early to bother remembering (and to offer "continue"). */
export const MIN_RESUME_SECONDS = 30;

export function canResume(position: number, duration: number): boolean {
  return position >= MIN_RESUME_SECONDS && !isFinished(position, duration);
}

export type EpisodeRef = { season: number; episode: number };

/** Next episode, crossing into the next season. Specials (season 0) are skipped. */
export function nextEpisode(seasons: SeasonSummary[], current: EpisodeRef): EpisodeRef | null {
  const ordered = seasons
    .filter((s) => s.season_number > 0 && s.episode_count > 0)
    .sort((a, b) => a.season_number - b.season_number);
  const here = ordered.find((s) => s.season_number === current.season);
  if (here && current.episode < here.episode_count) {
    return { season: current.season, episode: current.episode + 1 };
  }
  const following = ordered.find((s) => s.season_number > current.season);
  return following ? { season: following.season_number, episode: 1 } : null;
}

export function firstEpisode(seasons: SeasonSummary[]): EpisodeRef {
  const first = seasons
    .filter((s) => s.season_number > 0 && s.episode_count > 0)
    .sort((a, b) => a.season_number - b.season_number)[0];
  return { season: first?.season_number ?? 1, episode: 1 };
}

/** 83 → "1:23", 3723 → "1:02:03" */
export function formatTime(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}

export const episodeLabel = (e: EpisodeRef) => `S${e.season} E${e.episode}`;
