/**
 * Cinemeta is the catalogue Stremio itself uses, so its IMDb ids are the ones addons know.
 * TMDB lacks the IMDb id of some titles; there the id is looked up here by name and year.
 */
import type { MediaKind } from '@/lib/tmdb/types';
import { addonGet, imdbIdOf, parseMetas, stremioType } from './stremio';

const CINEMETA = 'https://v3-cinemeta.strem.io';

export type ImdbCandidate = { id: string; name: string; year: number | null };

/** First year in "1999", "2008–2013", "2008-". */
const yearOf = (info: string | null): number | null => {
  const y = /\b(1[89]\d{2}|20\d{2})\b/.exec(info ?? '')?.[1];
  return y ? Number(y) : null;
};

export async function searchCinemeta(
  title: string,
  kind: MediaKind,
  signal?: AbortSignal,
): Promise<ImdbCandidate[]> {
  const url = `${CINEMETA}/catalog/${stremioType(kind)}/top/search=${encodeURIComponent(title)}.json`;
  return parseMetas(await addonGet(url, signal), 10).flatMap((m) =>
    imdbIdOf(m.id) ? [{ id: m.id, name: m.name, year: yearOf(m.releaseInfo) }] : [],
  );
}

const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '');

/**
 * The candidate that is this title: same name (any of `names`) and a release year within a
 * year of ours. Null when none is certain, so a wrong title is never played.
 */
export function pickImdb(
  candidates: ImdbCandidate[],
  names: string[],
  year: number | null,
): string | null {
  const wanted = new Set(names.map(norm).filter(Boolean));
  const named = candidates.filter((c) => wanted.has(norm(c.name)));
  const fits = named.filter(
    (c) => year === null || c.year === null || Math.abs(c.year - year) <= 1,
  );
  // Several remakes with the same name: take the closest year.
  fits.sort(
    (a, b) =>
      Math.abs((a.year ?? year ?? 0) - (year ?? 0)) - Math.abs((b.year ?? year ?? 0) - (year ?? 0)),
  );
  return fits[0]?.id ?? null;
}

/** Looks the title up under each name; null when Cinemeta doesn't know it. */
export async function findImdbId(
  names: string[],
  kind: MediaKind,
  year: number | null,
  signal?: AbortSignal,
): Promise<string | null> {
  const unique = [...new Set(names.filter(Boolean))];
  for (const name of unique) {
    const found = pickImdb(await searchCinemeta(name, kind, signal).catch(() => []), unique, year);
    if (found) return found;
  }
  return null;
}
