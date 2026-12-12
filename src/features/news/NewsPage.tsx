import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { MessageKey } from '@/i18n/en';
import { useI18n } from '@/i18n/i18n';
import { PageLoader } from '@/components/ui/LogoLoader';
import { useImagesReady, usePageReady } from '@/lib/preload';
import { useAgo, useNow } from './format';
import { Meta, Thumb } from './parts';
import { articlePath, useNews, type NewsCategory, type NewsItem } from './useNews';

const TABS: { id: 'all' | NewsCategory; key: MessageKey }[] = [
  { id: 'all', key: 'news.all' },
  { id: 'movies', key: 'nav.movies' },
  { id: 'series', key: 'nav.series' },
  { id: 'anime', key: 'nav.anime' },
];

const PAGE = 15;

function Lead({ item, now }: { item: NewsItem; now: number }) {
  return (
    <Link
      to={articlePath(item)}
      className="group grid gap-5 border-b border-white/10 pb-8 md:grid-cols-[1.4fr_1fr] md:items-center"
    >
      <Thumb item={item} className="aspect-video" />
      <div className="flex flex-col gap-3">
        <Meta item={item} now={now} />
        <h2 className="group-hover:text-accent text-2xl leading-tight font-extrabold transition-colors sm:text-3xl">
          {item.title}
        </h2>
        <p className="text-muted line-clamp-4">{item.summary}</p>
      </div>
    </Link>
  );
}

function Row({ item, now }: { item: NewsItem; now: number }) {
  return (
    <li>
      <Link
        to={articlePath(item)}
        className="group flex items-start gap-4 border-b border-white/10 py-5"
      >
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <Meta item={item} now={now} />
          <h3 className="group-hover:text-accent text-lg leading-snug font-bold transition-colors">
            {item.title}
          </h3>
          <p className="text-muted line-clamp-2 hidden text-sm sm:block">{item.summary}</p>
        </div>
        <Thumb item={item} className="aspect-[4/3] w-28 shrink-0 sm:w-40" />
      </Link>
    </li>
  );
}

export function NewsPage() {
  const { t } = useI18n();
  const { data, isPending, isError, isFetching, refetch, dataUpdatedAt } = useNews();
  const [tab, setTab] = useState<'all' | NewsCategory>('all');
  const [shown, setShown] = useState(PAGE);
  const now = useNow(15_000);
  const ago = useAgo();

  // What is on screen is a snapshot: stories that arrive while you read wait behind a
  // "N new stories" button instead of pushing the page around under your eyes.
  const [snapshot, setSnapshot] = useState<NewsItem[] | null>(null);
  if (data && snapshot === null) setSnapshot(data.items); // the first list is the snapshot
  const shownItems = useMemo(() => snapshot ?? data?.items ?? [], [snapshot, data]);
  const known = useMemo(() => new Set(shownItems.map((i) => i.id)), [shownItems]);
  const waiting = (data?.items ?? []).filter((i) => !known.has(i.id));

  const items = useMemo(
    () => shownItems.filter((i) => tab === 'all' || i.category === tab),
    [shownItems, tab],
  );
  const [lead, ...rest] = items;
  const fresh = isFetching && !isPending;
  // The headlines at the top arrive with their pictures.
  const imagesReady = useImagesReady(
    rest
      .slice(0, 5)
      .concat(lead ?? [])
      .map((i) => i.image),
  );
  const ready = usePageReady(!isPending && imagesReady, 'news');

  if (!ready) return <PageLoader />;

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-3xl font-black tracking-tight sm:text-4xl">{t('news.title')}</h1>
        <p className="text-muted flex items-center gap-2 text-xs">
          <span className="text-accent flex items-center gap-1.5 font-bold tracking-wide uppercase">
            <span aria-hidden className="relative flex size-2">
              <span className="bg-accent absolute inline-flex size-full animate-ping rounded-full opacity-60" />
              <span className="bg-accent relative inline-flex size-2 rounded-full" />
            </span>
            {t('news.live')}
          </span>
          {dataUpdatedAt > 0 && (
            <span>
              {fresh ? t('news.refreshing') : t('news.updated', { when: ago(dataUpdatedAt, now) })}
            </span>
          )}
        </p>
      </header>

      {waiting.length > 0 && (
        <button
          type="button"
          onClick={() => {
            setSnapshot(data?.items ?? null);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="bg-accent text-bg hover:bg-accent-strong sticky top-20 z-30 self-center rounded-full px-5 py-2 text-sm font-bold shadow-lg shadow-black/40"
        >
          ↑ {t('news.newStories', { n: waiting.length })}
        </button>
      )}

      <div role="tablist" className="flex gap-6 overflow-x-auto border-b border-white/10">
        {TABS.map((tb) => (
          <button
            key={tb.id}
            role="tab"
            aria-selected={tab === tb.id}
            onClick={() => {
              setTab(tb.id);
              setShown(PAGE);
            }}
            className={`-mb-px shrink-0 border-b-2 pb-3 text-sm font-semibold transition-colors ${
              tab === tb.id
                ? 'border-accent text-text'
                : 'text-muted hover:text-text border-transparent'
            }`}
          >
            {t(tb.key)}
          </button>
        ))}
      </div>

      {isPending ? (
        <div className="flex flex-col gap-4">
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="bg-surface h-28 animate-pulse rounded-xl" />
          ))}
        </div>
      ) : isError || !lead ? (
        <div className="bg-surface text-muted rounded-2xl p-10 text-center">
          <p>{t('news.error')}</p>
          <button
            type="button"
            onClick={() => void refetch()}
            className="text-accent mt-3 font-semibold underline"
          >
            {t('news.refresh')}
          </button>
        </div>
      ) : (
        <>
          <Lead item={lead} now={now} />
          <ul>
            {rest.slice(0, shown).map((i) => (
              <Row key={i.id} item={i} now={now} />
            ))}
          </ul>
          {shown < rest.length && (
            <button
              type="button"
              onClick={() => setShown((n) => n + PAGE)}
              className="border-border hover:border-accent hover:text-accent self-center rounded-full border px-6 py-2.5 text-sm font-semibold transition-colors"
            >
              {t('news.more')}
            </button>
          )}
        </>
      )}
    </div>
  );
}
