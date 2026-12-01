import { cdnCache, errorResponse, json } from './_lib/http.js';
import { pageImage, parseFeed, readerBlocks, type FeedItem } from './_lib/rss.js';

const HOUR = 3600;
/** The list is shared for this long at the edge: new stories show within about a minute. */
const LIVE_SECONDS = 45;

type Category = 'movies' | 'series' | 'anime';

/** Public entertainment feeds. A feed that is down is skipped; the rest still show. */
const FEEDS: { source: string; category: Category; url: string }[] = [
  { source: 'Variety', category: 'movies', url: 'https://variety.com/v/film/feed/' },
  {
    source: 'The Hollywood Reporter',
    category: 'movies',
    url: 'https://www.hollywoodreporter.com/c/movies/feed/',
  },
  { source: '/Film', category: 'movies', url: 'https://www.slashfilm.com/feed/' },
  { source: 'Collider', category: 'movies', url: 'https://collider.com/feed/' },
  { source: 'IGN', category: 'movies', url: 'https://feeds.feedburner.com/ign/movies-all' },
  { source: 'IndieWire', category: 'movies', url: 'https://www.indiewire.com/feed/' },
  { source: 'Variety', category: 'series', url: 'https://variety.com/v/tv/feed/' },
  {
    source: 'The Hollywood Reporter',
    category: 'series',
    url: 'https://www.hollywoodreporter.com/c/tv/feed/',
  },
  { source: 'Screen Rant', category: 'series', url: 'https://screenrant.com/feed/' },
  {
    source: 'Anime News Network',
    category: 'anime',
    url: 'https://www.animenewsnetwork.com/all/rss.xml',
  },
  { source: 'Crunchyroll News', category: 'anime', url: 'https://www.crunchyroll.com/news/rss' },
  { source: 'MyAnimeList', category: 'anime', url: 'https://myanimelist.net/rss/news.xml' },
];

/** A story in the list: no body (that is asked for when it is opened). */
export type NewsItem = Omit<FeedItem, 'content'> & {
  id: string;
  /** Which feed it came from: the article request looks the full text up there. */
  feed: number;
  source: string;
  category: Category;
  hasContent: boolean;
};

/** Pictures found on article pages (or their absence), kept while the function stays warm. */
const pagePictures = new Map<string, string | null>();

/** Fetches a few pages' pictures at once; what isn't done by the budget is done next time. */
async function fillPictures(items: NewsItem[], budgetMs = 2500): Promise<void> {
  const missing = items.filter((i) => !i.image && !pagePictures.has(i.url)).slice(0, 12);
  const work = missing.map(async (i) => {
    try {
      const res = await fetch(i.url, {
        signal: AbortSignal.timeout(4_000),
        redirect: 'follow',
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; CouchPotatoes/1.0)',
          Accept: 'text/html',
        },
      });
      pagePictures.set(i.url, res.ok ? pageImage(await res.text()) : null);
    } catch {
      pagePictures.set(i.url, null);
    }
  });
  await Promise.race([Promise.allSettled(work), new Promise((r) => setTimeout(r, budgetMs))]);
}

const MAX_AGE_DAYS = 14;
const PER_FEED = 15;
/** Newest stories kept per category, so a busy one doesn't push the others out. */
const QUOTA: Record<Category, number> = { movies: 40, series: 30, anime: 30 };

async function loadFeed(index: number): Promise<FeedItem[]> {
  const feed = FEEDS[index]!;
  const res = await fetch(feed.url, {
    signal: AbortSignal.timeout(8_000),
    headers: {
      'User-Agent': 'Mozilla/5.0 (compatible; CouchPotatoes/1.0)',
      Accept: 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.5',
    },
  });
  if (!res.ok) throw new Error(`${feed.source} ${res.status}`);
  return parseFeed(await res.text());
}

const normalise = (title: string) =>
  title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** One story in full: only fetched from our own list of feeds, never from a given address. */
async function article(feedParam: string, url: string): Promise<Response> {
  const index = Number(feedParam);
  if (!Number.isInteger(index) || index < 0 || index >= FEEDS.length) {
    return errorResponse(400, 'Bad feed');
  }
  let items: FeedItem[];
  try {
    items = await loadFeed(index);
  } catch {
    return errorResponse(502, 'The source is not answering');
  }
  let item = items.find((i) => i.url === url);
  if (!item) return errorResponse(404, 'This story is no longer in the feed');
  const feed = FEEDS[index]!;
  // The page itself (its address came from the feed): the feeds only carry an excerpt.
  let content = item.content;
  let image = item.image;
  try {
    const page = await fetch(item.url, {
      signal: AbortSignal.timeout(8_000),
      redirect: 'follow',
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; CouchPotatoes/1.0)',
        Accept: 'text/html',
      },
    });
    if (page.ok) {
      const html = (await page.text()).slice(0, 2_000_000);
      // A story the feed gave no picture for may still have one on its page.
      image = item.image ?? pageImage(html);
      const read = readerBlocks(html, { title: item.title, image });
      if (read.filter((b) => b.type === 'p').length >= 3) content = read;
    }
  } catch {
    // the excerpt from the feed is shown instead
  }
  item = { ...item, content, image };
  return json(
    {
      ...item,
      id: `${feed.source}:${item.url}`,
      feed: index,
      source: feed.source,
      category: feed.category,
    },
    { headers: { 'Cache-Control': cdnCache(HOUR, HOUR * 6) } },
  );
}

/**
 * GET /api/news            the stories, merged and newest first
 * GET /api/news?feed=N&url=… one story with its text
 * Fetched on the server (the feeds don't allow browsers to read them) and cached at the
 * edge for an hour, so the page shows fresh stories every hour without hammering the sources.
 */
export async function GET(request: Request): Promise<Response> {
  const params = new URL(request.url).searchParams;
  const wanted = params.get('url');
  if (wanted) return article(params.get('feed') ?? '', wanted);

  const results = await Promise.allSettled(FEEDS.map((_, i) => loadFeed(i)));
  const cutoff = Date.now() - MAX_AGE_DAYS * 86_400_000;
  const seenUrl = new Set<string>();
  const seenTitle = new Set<string>();
  const items: NewsItem[] = results
    .flatMap((r, feed) =>
      r.status === 'fulfilled'
        ? r.value.slice(0, PER_FEED).map(({ content, ...item }): NewsItem => ({
            ...item,
            id: `${FEEDS[feed]!.source}:${item.url}`,
            feed,
            source: FEEDS[feed]!.source,
            category: FEEDS[feed]!.category,
            hasContent: content.length >= 3,
          }))
        : [],
    )
    .filter(
      (i) =>
        Date.parse(i.publishedAt) >= cutoff && Date.parse(i.publishedAt) <= Date.now() + 3_600_000,
    )
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
    .filter((i) => {
      const t = normalise(i.title);
      if (seenUrl.has(i.url) || seenTitle.has(t)) return false;
      seenUrl.add(i.url);
      seenTitle.add(t);
      return true;
    })
    .filter(
      (i, _, all) => all.filter((o) => o.category === i.category).indexOf(i) < QUOTA[i.category],
    );

  await fillPictures(items);
  for (const i of items) i.image ??= pagePictures.get(i.url) ?? null;

  if (items.length === 0) return errorResponse(502, 'No news right now');
  return json(
    { updatedAt: new Date().toISOString(), items },
    { headers: { 'Cache-Control': cdnCache(LIVE_SECONDS, 300) } },
  );
}
