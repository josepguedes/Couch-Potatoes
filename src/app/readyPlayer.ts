import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { discoverParams, readFilters } from '@/features/catalogue/filters';
import { useI18n } from '@/i18n/i18n';
import { freshAnime } from '@/features/catalogue/animeLists';
import { prefetchPaged, prefetchTmdb } from '@/lib/tmdb/hooks';

const saving = () =>
  Boolean((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData);

/** Gets the player and its converter (about 10 MB, kept) ready before the first Play. */
export function useReadyPlayer(enabled: boolean) {
  useEffect(() => {
    if (!enabled || saving()) return;
    const id = setTimeout(() => {
      void import('@/features/player/Player').catch(() => {});
      void import('@/features/player/ondevice/ffmpeg').then((m) => m.loadFFmpeg()).catch(() => {});
    }, 4000);
    return () => clearTimeout(id);
  }, [enabled]);
}

/** Gets the sections of the bottom bar ready, so changing to one doesn't wait. */
export function useReadySections(enabled: boolean) {
  const { lang } = useI18n();
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!enabled || saving()) return;
    const id = setTimeout(() => {
      for (const page of [
        import('@/features/catalogue/BrowsePage'),
        import('@/features/details/DetailsPage'),
        import('@/features/catalogue/HomePage'),
        import('@/features/catalogue/AnimePage'),
        import('@/features/library/LibraryPage'),
        import('@/features/catalogue/SearchPage'),
      ])
        page.catch(() => {});
      const filters = readFilters(new URLSearchParams());
      for (const kind of ['movie', 'tv'] as const)
        void prefetchPaged(queryClient, lang, `discover/${kind}`, discoverParams(kind, filters));
      const anime = freshAnime();
      void prefetchTmdb(queryClient, lang, anime.path, anime.params);
    }, 1200);
    return () => clearTimeout(id);
  }, [enabled, lang, queryClient]);
}
