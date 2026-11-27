import { useI18n } from '@/i18n/i18n';
import type { MediaType } from '@/lib/database.types';
import { useInWatchlist, useToggleWatchlist } from './hooks';

/** "+ A minha lista" / "✓ Na minha lista". */
export function WatchlistButton({ tmdbId, mediaType }: { tmdbId: number; mediaType: MediaType }) {
  const { t } = useI18n();
  const saved = useInWatchlist(tmdbId, mediaType);
  const toggle = useToggleWatchlist();

  return (
    <button
      type="button"
      aria-pressed={saved}
      onClick={() => toggle.mutate({ tmdbId, mediaType, add: !saved })}
      className={`inline-flex min-h-12 items-center gap-2 rounded-lg px-5 font-semibold backdrop-blur transition-colors ${
        saved
          ? 'border-accent text-accent border bg-black/30 hover:bg-black/50'
          : 'border border-white/25 bg-black/30 text-white hover:border-white/60'
      }`}
    >
      <span aria-hidden className="text-lg leading-none">
        {saved ? '✓' : '+'}
      </span>
      {t(saved ? 'watchlist.saved' : 'watchlist.add')}
    </button>
  );
}
