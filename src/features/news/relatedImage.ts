/**
 * A picture for a story that has none: find the title (or person) the headline is about in
 * TMDB and use its image. Only a match whose name is really in the headline is used, so a
 * story never gets a picture of something else.
 */
import type { MediaSummary } from '@/lib/tmdb/types';

const SMALL = new Set([
  'of',
  'the',
  'and',
  'to',
  'in',
  'a',
  'an',
  'for',
  'on',
  'at',
  'vs',
  'de',
  'la',
]);

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** Names the headline may be about, most likely first: quoted titles, then proper nouns. */
export function titleCandidates(headline: string): string[] {
  const text = headline
    .replace(/\s*[‒–—-]\s*(episode|ep\.?)\s*\d+.*$/i, '')
    .replace(/\b(anime|series|season \d+|movie|film)?\s*review\b.*$/i, '')
    .trim();
  const out: string[] = [];
  const add = (c: string) => {
    const v = c.replace(/^[\s:,.-]+|[\s:,.-]+$/g, '');
    if (v.length >= 3 && !out.some((o) => norm(o) === norm(v))) out.push(v);
  };
  for (const m of text.matchAll(/(?:^|[\s(])[“"‘]([^”"’]{3,60})[”"’](?=[\s,.:;!?)]|$)/g))
    add(m[1]!);
  // Runs of capitalised words ("Nia Liston: The Merciless Maiden", "Michael Caine").
  const words = text.split(/\s+/);
  let run: string[] = [];
  const flush = () => {
    while (run.length && SMALL.has(run[run.length - 1]!.toLowerCase())) run.pop();
    if (run.length >= 2 || (run.length === 1 && run[0]!.length >= 6)) add(run.join(' '));
    run = [];
  };
  for (const w of words) {
    const clean = w.replace(/^[“"‘(]+|[”"’)]+$/g, '');
    if (/^[A-Z0-9]/.test(clean)) run.push(clean.replace(/[,;!?]$/, ''));
    else if (run.length && SMALL.has(clean.toLowerCase())) run.push(clean);
    else flush();
    if (/[,;!?]$/.test(w)) flush();
  }
  flush();
  return out.slice(0, 4);
}

export type Match = { path: string; kind: 'backdrop' | 'poster' | 'profile' };

/** The best image among TMDB results whose name appears in the headline. */
export function pickRelatedImage(
  results: (MediaSummary & { profile_path?: string | null })[],
  headline: string,
): Match | null {
  const h = ` ${norm(headline)} `;
  for (const r of results) {
    const name = norm(r.title ?? r.name ?? '');
    if (name.length < 4 || !h.includes(` ${name} `)) continue;
    if (r.media_type === 'person') {
      if (r.profile_path) return { path: r.profile_path, kind: 'profile' };
    } else if (r.backdrop_path) return { path: r.backdrop_path, kind: 'backdrop' };
    else if (r.poster_path) return { path: r.poster_path, kind: 'poster' };
  }
  return null;
}
