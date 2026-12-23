import { useEffect, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { LoadingImage } from '@/components/ui/LoadingImage';
import { useI18n } from '@/i18n/i18n';
import { PageLoader } from '@/components/ui/LogoLoader';
import { useImagesReady, usePageReady } from '@/lib/preload';
import { useAgo } from './format';
import { CATEGORY_KEY } from './categories';
import { Meta, NewsCover, Thumb } from './parts';
import { useStoryImage } from './useStoryImage';
import { articlePath, useArticle, useNews, type Block, type NewsItem } from './useNews';

/** The thin bar at the top of the window showing how far down the story you are. */
function ReadingProgress() {
  const [pct, setPct] = useState(0);
  useEffect(() => {
    const onScroll = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      setPct(max > 0 ? Math.min(100, (window.scrollY / max) * 100) : 0);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  return (
    <div aria-hidden className="fixed inset-x-0 top-0 z-50 h-0.5">
      <div
        className="bg-accent h-full transition-[width] duration-150"
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

/** A picture's description, unless it is only a file name. */
const caption = (alt: string) => (alt.includes(' ') && !/\.\w{3,4}$/.test(alt) ? alt : '');

/**
 * One typography for every source: the first paragraph is the lead, the rest is body text
 * at one size and spacing, and headings, quotes, lists and pictures follow one style.
 */
function Body({ blocks }: { blocks: Block[] }) {
  const out: ReactNode[] = [];
  let leadDone = false;
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i]!;
    if (b.type === 'li') {
      const items: string[] = [];
      const start = i;
      while (blocks[i]?.type === 'li') items.push((blocks[i++] as { text: string }).text);
      i--;
      out.push(
        <ul key={start} className="marker:text-accent list-disc space-y-2 pl-6">
          {items.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>,
      );
    } else if (b.type === 'h') {
      out.push(
        <h2 key={i} className="mt-6 flex items-stretch gap-3 text-2xl leading-snug font-extrabold">
          <span aria-hidden className="bg-accent w-1 shrink-0 rounded-full" />
          {b.text}
        </h2>,
      );
    } else if (b.type === 'quote') {
      out.push(
        <blockquote
          key={i}
          className="border-accent bg-surface rounded-r-2xl border-l-4 px-6 py-5 text-xl leading-relaxed font-medium italic"
        >
          {b.text}
        </blockquote>,
      );
    } else if (b.type === 'img') {
      const cap = caption(b.alt);
      out.push(
        <figure key={i} className="flex flex-col gap-2">
          <img
            src={b.url}
            alt={b.alt}
            loading="lazy"
            referrerPolicy="no-referrer"
            className="bg-surface w-full rounded-2xl"
          />
          {cap && <figcaption className="text-muted px-1 text-sm">{cap}</figcaption>}
        </figure>,
      );
    } else if (!leadDone) {
      leadDone = true;
      out.push(
        <p key={i} className="text-text text-xl leading-9 font-medium">
          {b.text}
        </p>,
      );
    } else {
      out.push(
        <p key={i} className="text-text/90 text-[17px] leading-8">
          {b.text}
        </p>,
      );
    }
  }
  return <div className="flex flex-col gap-6">{out}</div>;
}

function Aside({ item, related }: { item: NewsItem; related: NewsItem[] }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const share = async () => {
    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title: item.title, url });
        return;
      } catch {
        // cancelled: nothing to do
      }
    }
    await navigator.clipboard?.writeText(url).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <aside className="flex flex-col gap-6 lg:sticky lg:top-24 lg:self-start">
      <section className="bg-surface border-border flex flex-col gap-4 rounded-2xl border p-5">
        <div className="flex items-center gap-3">
          <span
            aria-hidden
            className="bg-accent/15 text-accent grid size-11 place-items-center rounded-xl text-lg font-black"
          >
            {item.source
              .replace(/[^A-Za-z]/g, '')
              .charAt(0)
              .toUpperCase() || 'N'}
          </span>
          <div className="min-w-0 leading-tight">
            <p className="text-muted text-xs">{t('news.source')}</p>
            <p className="truncate font-bold">{item.source}</p>
          </div>
        </div>
        <a
          href={item.url}
          target="_blank"
          rel="noopener noreferrer"
          className="bg-accent text-bg hover:bg-accent-strong rounded-full px-4 py-2.5 text-center text-sm font-bold"
        >
          {t('news.original', { source: item.source })} ↗
        </a>
        <button
          type="button"
          onClick={() => void share()}
          className="border-border hover:border-accent hover:text-accent rounded-full border px-4 py-2.5 text-sm font-semibold transition-colors"
        >
          {copied ? t('news.copied') : t('news.share')}
        </button>
        <p className="text-muted text-xs leading-relaxed">
          {t('news.credit', { source: item.source })}
        </p>
      </section>

      {related.length > 0 && (
        <section className="flex flex-col gap-1">
          <h2 className="text-muted mb-2 text-xs font-bold tracking-[0.2em] uppercase">
            {t('news.related')} · {t(CATEGORY_KEY[item.category])}
          </h2>
          <ul>
            {related.map((r) => (
              <li key={r.id}>
                <Link
                  to={articlePath(r)}
                  className="group flex items-start gap-3 border-t border-white/10 py-3"
                >
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <Meta item={r} category={false} />
                    <span className="group-hover:text-accent line-clamp-3 text-sm leading-snug font-semibold transition-colors">
                      {r.title}
                    </span>
                  </div>
                  <Thumb item={r} className="aspect-square w-16 shrink-0" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </aside>
  );
}

/** A story read inside the app. The list gives the top of the page at once; the text follows. */
export function ArticlePage() {
  const { t, lang } = useI18n();
  const [params] = useSearchParams();
  const feedParam = params.get('feed');
  const feed = feedParam !== null && /^\d+$/.test(feedParam) ? Number(feedParam) : null;
  const url = params.get('url');
  const ago = useAgo();

  const list = useNews();
  const fromList = list.data?.items.find((i) => i.url === url);
  const article = useArticle(feed, url);
  const item: NewsItem | undefined = article.data ?? fromList;
  const blocks = article.data?.content ?? [];
  const hero = useStoryImage(item);
  const related = (list.data?.items ?? [])
    .filter((i) => i.url !== url && i.category === item?.category)
    .slice(0, 5);

  // The whole story at once: its text and main picture.
  const heroReady = useImagesReady([hero.src]);
  const ready = usePageReady(!article.isPending && heroReady, url ?? '', 10_000);

  if (!url || feed === null || (article.isError && !fromList)) {
    return (
      <div className="mx-auto max-w-2xl py-16 text-center">
        <p className="text-muted">{t('news.articleGone')}</p>
        <Link to="/news" className="text-accent mt-4 inline-block font-semibold underline">
          ← {t('nav.news')}
        </Link>
      </div>
    );
  }

  if (!ready) return <PageLoader />;

  const date = item
    ? new Intl.DateTimeFormat(lang, { dateStyle: 'long', timeStyle: 'short' }).format(
        new Date(item.publishedAt),
      )
    : '';
  const wordCount = blocks.reduce((n, b) => n + ('text' in b ? b.text.split(/\s+/).length : 0), 0);
  const readMinutes = wordCount > 120 ? Math.max(1, Math.round(wordCount / 220)) : null;

  return (
    <div className="mx-auto max-w-6xl">
      <ReadingProgress />
      <Link to="/news" className="text-muted hover:text-text mb-6 inline-block text-sm font-medium">
        ← {t('nav.news')}
      </Link>

      <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_320px]">
        <article className="flex min-w-0 flex-col gap-8">
          {item ? (
            <header className="flex flex-col gap-4">
              <Meta item={item} />
              <h1 className="text-3xl leading-tight font-black tracking-tight sm:text-4xl lg:text-5xl">
                {item.title}
              </h1>
              <p className="text-muted flex flex-wrap items-center gap-x-3 gap-y-1 border-y border-white/10 py-3 text-sm">
                {item.author && <span className="text-text font-semibold">{item.author}</span>}
                <span>{date}</span>
                <span>{ago(item.publishedAt)}</span>
                {readMinutes && <span>{t('news.minRead', { n: readMinutes })}</span>}
              </p>
            </header>
          ) : (
            <div className="bg-surface h-40 animate-pulse rounded-2xl" />
          )}

          {item && (
            <div className="relative aspect-video w-full overflow-hidden rounded-2xl">
              {hero.src ? (
                <LoadingImage
                  src={hero.src}
                  potato="size-12"
                  alt=""
                  referrerPolicy="no-referrer"
                  className="size-full object-cover object-top"
                />
              ) : (
                <NewsCover item={item} large />
              )}
            </div>
          )}

          {article.isPending ? (
            <div className="flex flex-col gap-4">
              {item?.summary && <p className="text-xl leading-9 font-medium">{item.summary}</p>}
              {Array.from({ length: 6 }, (_, i) => (
                <div
                  key={i}
                  className="bg-surface h-4 animate-pulse rounded"
                  style={{ width: `${96 - i * 6}%` }}
                />
              ))}
            </div>
          ) : blocks.length > 0 ? (
            <Body blocks={blocks} />
          ) : (
            item && <p className="text-xl leading-9 font-medium">{item.summary}</p>
          )}

          {item && !article.isPending && (
            <a
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className="border-border bg-surface hover:border-accent flex items-center justify-between gap-3 rounded-2xl border p-5 transition-colors"
            >
              <span className="text-muted text-sm">
                {t('news.continue', { source: item.source })}
              </span>
              <span className="text-accent shrink-0 font-semibold">
                {t('news.original', { source: item.source })} ↗
              </span>
            </a>
          )}
        </article>

        {item && <Aside item={item} related={related} />}
      </div>
    </div>
  );
}
