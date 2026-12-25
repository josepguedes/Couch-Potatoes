import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useI18n } from '@/i18n/i18n';
import { kindOf, type MediaKind, type MediaSummary } from '@/lib/tmdb/types';

type Kept = { results?: MediaSummary[]; pages?: { results?: MediaSummary[] }[] };

/** What the lists already say about a title: enough for the top of its page. */
export function useKnownTitle(kind: MediaKind, id: number): MediaSummary | null {
  const queryClient = useQueryClient();
  const { lang } = useI18n();
  const [known] = useState(() => {
    for (const key of ['tmdb-paged', 'tmdb'])
      for (const [path, data] of queryClient.getQueriesData<Kept>({ queryKey: [key, lang] })) {
        const listKind: MediaKind = /\btv\b/.test(String(path[2])) ? 'tv' : 'movie';
        const lists = data?.pages ?? (data ? [data] : []);
        for (const { results } of lists)
          for (const m of Array.isArray(results) ? results : [])
            if (m?.id === id && kindOf(m, listKind) === kind) return m;
      }
    return null;
  });
  return known;
}
