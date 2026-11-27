import { tmdbLanguage } from '@/i18n/i18n';
import type { Language } from '@/lib/database.types';

export class TmdbError extends Error {
  constructor(public readonly status: number) {
    super(`TMDB request failed (${status})`);
  }
}

export type Params = Record<string, string | number | undefined | null | false>;

/** GET through our cached proxy (/api/tmdb?path=...). The TMDB token stays on the server. */
export async function tmdbGet<T>(
  path: string,
  lang: Language,
  params: Params = {},
  signal?: AbortSignal,
): Promise<T> {
  const search = new URLSearchParams({ language: tmdbLanguage[lang] });
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== false && value !== '') {
      search.set(key, String(value));
    }
  }
  search.sort(); // same order as the server → better CDN cache hits
  const res = await fetch(
    `/api/tmdb?path=${encodeURIComponent(path).replace(/%2F/gi, '/')}&${search}`,
    {
      signal,
    },
  );
  if (!res.ok) throw new TmdbError(res.status);
  return (await res.json()) as T;
}
