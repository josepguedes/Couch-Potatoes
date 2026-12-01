import { useQuery } from '@tanstack/react-query';

export type NewsCategory = 'movies' | 'series' | 'anime';
export type NewsItem = {
  id: string;
  /** Which feed it came from (the article request needs it). */
  feed: number;
  title: string;
  summary: string;
  url: string;
  image: string | null;
  publishedAt: string;
  author: string | null;
  source: string;
  category: NewsCategory;
};
export type Block =
  { type: 'p' | 'h' | 'quote' | 'li'; text: string } | { type: 'img'; url: string; alt: string };
export type Article = NewsItem & { content: Block[] };
export type NewsFeed = { updatedAt: string; items: NewsItem[] };

/** The page asks again this often while it is open and visible: news as it happens. */
export const NEWS_POLL_MS = 60 * 1000;
/** A story's text doesn't change after it is published. */
const ARTICLE_STALE_MS = 30 * 60 * 1000;

async function get<T>(url: string, signal: AbortSignal): Promise<T> {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`News failed (${res.status})`);
  return res.json() as Promise<T>;
}

export function useNews() {
  return useQuery({
    queryKey: ['news'],
    queryFn: ({ signal }) => get<NewsFeed>('/api/news', signal),
    staleTime: 30_000,
    refetchInterval: NEWS_POLL_MS,
    refetchIntervalInBackground: false, // a hidden tab doesn't keep asking
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    retry: 1,
  });
}

/** Where a story opens inside the app. */
export const articlePath = (item: Pick<NewsItem, 'feed' | 'url'>) =>
  `/news/read?feed=${item.feed}&url=${encodeURIComponent(item.url)}`;

/** One story with its text (read from the source's page by our server). */
export function useArticle(feed: number | null, url: string | null) {
  return useQuery({
    queryKey: ['news-article', feed, url],
    queryFn: ({ signal }) =>
      get<Article>(`/api/news?feed=${feed}&url=${encodeURIComponent(url!)}`, signal),
    enabled: feed !== null && Boolean(url),
    staleTime: ARTICLE_STALE_MS,
    retry: 1,
  });
}
