/**
 * Asking subtitle addons for a video's subtitles, hard: one addon having a bad moment
 * must not hide its subtitles, so a failed request is repeated, and when a file is known
 * (hash, size, name) the addon is asked both for files made for it and for the title's
 * plain list. Shared by the player and by `scripts/subtitle-deep-search.ts`.
 */
import { addonGet, parseSubtitleList, resourceUrl, type StreamSubtitle } from '../addons/stremio';

/**
 * Public OpenSubtitles addon, always asked so there are subtitles even when the family
 * hasn't installed a subtitles addon (skipped when it is installed already).
 */
export const OPENSUBTITLES_MANIFEST = 'https://opensubtitles-v3.strem.io/manifest.json';

/** What subtitle addons can match a file by (sent as `videoHash`, `videoSize`, `filename`). */
export type FileMatch = { hash?: string | null; size?: number | null; filename?: string | null };

export type AddonReport = {
  url: string;
  /** Requests made (the matched one, the plain one, repeats). */
  requests: number;
  ms: number;
  /** Subtitles it listed (after removing repeats of the same link). */
  count: number;
  /** Last error, when every request failed. */
  error: string | null;
};

export type SearchOptions = {
  signal?: AbortSignal;
  /** Extra tries after a failed request. */
  retries?: number;
  /** Wait before a repeat, multiplied by the try number. */
  backoffMs?: number;
  get?: (url: string, signal?: AbortSignal) => Promise<unknown>;
};

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve) => {
    if (signal?.aborted) return resolve();
    const t = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => (clearTimeout(t), resolve()), { once: true });
  });

/** One request, repeated when it fails. Throws the last error. */
async function listWithRetry(
  url: string,
  opts: Required<Pick<SearchOptions, 'retries' | 'backoffMs' | 'get'>> & { signal?: AbortSignal },
  onRequest: () => void,
): Promise<StreamSubtitle[]> {
  let last: unknown;
  for (let attempt = 0; attempt <= opts.retries; attempt++) {
    if (opts.signal?.aborted) break;
    onRequest();
    try {
      const reply = (await opts.get(url, opts.signal)) as { subtitles?: unknown } | null;
      return parseSubtitleList(reply?.subtitles);
    } catch (err) {
      last = err;
      if (attempt < opts.retries) await sleep(opts.backoffMs * (attempt + 1), opts.signal);
    }
  }
  throw last ?? new Error('Aborted');
}

/** Removes repeats of the same link; the first (the matched one) wins. */
export function uniqueSubtitles(list: StreamSubtitle[]): StreamSubtitle[] {
  const seen = new Set<string>();
  return list.filter((s) => !seen.has(s.url) && seen.add(s.url));
}

export async function searchSubtitles(
  urls: string[],
  type: string,
  id: string,
  match: FileMatch | null,
  options: SearchOptions = {},
): Promise<{ subs: StreamSubtitle[]; reports: AddonReport[] }> {
  const opts = {
    signal: options.signal,
    retries: options.retries ?? 1,
    backoffMs: options.backoffMs ?? 600,
    get: options.get ?? addonGet,
  };
  const extra = match
    ? { videoHash: match.hash, videoSize: match.size, filename: match.filename }
    : undefined;
  const hasExtra = Boolean(extra && Object.values(extra).some(Boolean));

  const perAddon = await Promise.all(
    urls.map(async (u) => {
      const t0 = Date.now();
      const report: AddonReport = { url: u, requests: 0, ms: 0, count: 0, error: null };
      const onRequest = () => void report.requests++;
      // Matched and plain asked together: the matched list carries the sync flags, the plain
      // one still has what a failing matched request would have hidden.
      const asks = [
        ...(hasExtra ? [resourceUrl(u, 'subtitles', type, id, extra)] : []),
        resourceUrl(u, 'subtitles', type, id),
      ];
      const results = await Promise.allSettled(asks.map((a) => listWithRetry(a, opts, onRequest)));
      const subs = uniqueSubtitles(
        results.flatMap((r) => (r.status === 'fulfilled' ? r.value : [])),
      );
      report.count = subs.length;
      report.ms = Date.now() - t0;
      const failed = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected');
      if (failed.length === results.length) {
        const reason: unknown = failed[0]!.reason;
        report.error = reason instanceof Error ? reason.message : String(reason);
      }
      return { subs, report };
    }),
  );
  return {
    subs: uniqueSubtitles(perAddon.flatMap((a) => a.subs)),
    reports: perAddon.map((a) => a.report),
  };
}
