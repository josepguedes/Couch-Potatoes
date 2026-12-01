import { LoadingImage } from '@/components/ui/LoadingImage';
import { useI18n } from '@/i18n/i18n';
import { CATEGORY_KEY, FRESH_MS } from './categories';
import { useAgo, useNow } from './format';
import type { NewsItem } from './useNews';
import { useStoryImage } from './useStoryImage';

/** One line under or above every headline, the same in the list, the article and the sidebar. */
export function Meta({
  item,
  now: given,
  category = true,
}: {
  item: NewsItem;
  now?: number;
  category?: boolean;
}) {
  const { t } = useI18n();
  const ago = useAgo();
  const tick = useNow();
  const now = given ?? tick;
  const fresh = now - Date.parse(item.publishedAt) < FRESH_MS;
  return (
    <p className="text-muted flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
      {fresh && (
        <span className="bg-accent text-bg rounded px-1.5 py-0.5 font-bold tracking-wide uppercase">
          {t('news.new')}
        </span>
      )}
      {category && (
        <span className="text-accent font-semibold tracking-wide uppercase">
          {t(CATEGORY_KEY[item.category])}
        </span>
      )}
      <span className="text-text font-semibold">{item.source}</span>
      <span aria-hidden>·</span>
      <span>{ago(item.publishedAt, now)}</span>
    </p>
  );
}

const ICON: Record<NewsItem['category'], string> = { movies: '🎬', series: '📺', anime: '✨' };

/** A hue from the headline: the same story always gets the same colours. */
function hueOf(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) % 360;
  return h;
}

/** The cover of a story that has no picture: colours from its headline, its kind and source. */
export function NewsCover({ item, large = false }: { item: NewsItem; large?: boolean }) {
  const { t } = useI18n();
  const hue = hueOf(item.title);
  return (
    <div
      className="relative grid size-full place-items-center overflow-hidden"
      style={{
        background: `linear-gradient(135deg, hsl(${hue} 55% 28%), hsl(${(hue + 60) % 360} 60% 14%))`,
      }}
    >
      <span
        aria-hidden
        className="absolute -top-1/4 -right-1/6 size-3/4 rounded-full opacity-30 blur-2xl"
        style={{ background: `hsl(${(hue + 30) % 360} 80% 55%)` }}
      />
      <div className="relative flex flex-col items-center gap-1 text-center text-white/90">
        <span aria-hidden className={large ? 'text-6xl' : 'text-3xl'}>
          {ICON[item.category]}
        </span>
        {large && (
          <>
            <span className="text-sm font-black tracking-[0.3em] uppercase">
              {t(CATEGORY_KEY[item.category])}
            </span>
            <span className="text-xs text-white/60">{item.source}</span>
          </>
        )}
      </div>
    </div>
  );
}

/** A story's picture: its own, one for what it is about, or else a generated cover. */
export function Thumb({ item, className }: { item: NewsItem; className: string }) {
  const { src } = useStoryImage(item);
  return (
    <div className={`bg-surface-2 relative overflow-hidden rounded-xl ${className}`}>
      {src ? (
        <LoadingImage
          src={src}
          potato="size-8"
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          className="size-full object-cover object-top transition-transform duration-500 group-hover:scale-105"
        />
      ) : (
        <NewsCover item={item} />
      )}
    </div>
  );
}
