/**
 * Asking the stream addons for sources, hard enough not to miss any: every addon gets time
 * to answer and a second chance, and Torrentio is asked both with the player-friendly
 * filter and with the family's own settings, so the filter only changes the order and never
 * hides a source Stremio would show. Shared by the player and `scripts/source-search.ts`.
 */
import { addonGet, parseStreams, resourceUrl, supports, type AddonStream } from '../addons/stremio';
import { isTorrentio, strictTorrentioUrl } from '../addons/torrentio';
import type { Addon } from '../../lib/database.types';
import type { Candidate } from './ranking';

/** Debrid and scraper addons can take a while on a title nobody asked for lately. */
export const SOURCE_TIMEOUT_MS = 25_000;

export type SourceReport = {
  name: string;
  requests: number;
  ms: number;
  count: number;
  /** Set when a request failed and the addon's list may be incomplete. */
  error: string | null;
};

export type SourceSearchOptions = {
  signal?: AbortSignal;
  retries?: number;
  backoffMs?: number;
  /** Also ask Torrentio with the filtered settings (its results go first). */
  filtered?: boolean;
  get?: (url: string, signal?: AbortSignal) => Promise<unknown>;
  /**
   * Once there are sources, how much longer to wait for the slower requests before answering
   * with what arrived; `late` then brings the full answer. Unset: waits for all.
   */
  graceMs?: number;
};

export type SourceSearch = { streams: Candidate[]; reports: SourceReport[] };

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve) => {
    if (signal?.aborted) return resolve();
    const t = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => (clearTimeout(t), resolve()), { once: true });
  });

/** A refusal (404, 403…) won't change by asking again; "too many requests" will. */
const worthRetrying = (err: unknown) => {
  const status = Number(/\((\d{3})\)/.exec(err instanceof Error ? err.message : '')?.[1]);
  return !status || status >= 500 || status === 429 || status === 408;
};

async function ask(
  url: string,
  opts: Required<Pick<SourceSearchOptions, 'retries' | 'backoffMs' | 'get'>> & {
    signal?: AbortSignal;
  },
  onRequest: () => void,
): Promise<AddonStream[]> {
  for (let attempt = 0; ; attempt++) {
    onRequest();
    try {
      return parseStreams(await opts.get(url, opts.signal));
    } catch (err) {
      if (attempt >= opts.retries || opts.signal?.aborted || !worthRetrying(err)) throw err;
      await sleep(opts.backoffMs * (attempt + 1), opts.signal);
    }
  }
}

/** The same file twice (both Torrentio requests list most of them) is one source. */
export const sourceKey = (s: AddonStream) =>
  s.torrent ? `${s.torrent.infoHash}:${s.torrent.fileIdx ?? ''}` : s.href;

export async function searchSources(
  addons: Addon[],
  type: string,
  id: string,
  options: SourceSearchOptions = {},
): Promise<SourceSearch & { late?: Promise<SourceSearch> }> {
  const opts = {
    signal: options.signal,
    retries: options.retries ?? 1,
    backoffMs: options.backoffMs ?? 900,
    get:
      options.get ??
      ((url: string, signal?: AbortSignal) => addonGet(url, signal, SOURCE_TIMEOUT_MS)),
  };
  const started = Date.now();
  let onFirstSources = () => {};
  const firstSources = new Promise<void>((resolve) => (onFirstSources = resolve));

  const asked = addons
    .filter((a) => supports(a.manifest, 'stream', type, id))
    .map((addon) => {
      const report: SourceReport = { name: addon.name, requests: 0, ms: 0, count: 0, error: null };
      const urls = [addon.manifest_url];
      if (options.filtered !== false && isTorrentio(addon)) {
        const strict = strictTorrentioUrl(addon.manifest_url);
        if (strict !== addon.manifest_url) urls.unshift(strict);
      }
      /** By request, so the filtered one stays first whichever answers first. */
      const answers: (AddonStream[] | undefined)[] = urls.map(() => undefined);
      let waiting = urls.length;
      const done = Promise.all(
        urls.map(async (u, i) => {
          try {
            const url = resourceUrl(u, 'stream', type, id);
            answers[i] = await ask(url, opts, () => void report.requests++);
            if (answers[i]!.length) onFirstSources();
          } catch (err) {
            report.error ??= err instanceof Error ? err.message : String(err);
          } finally {
            if (--waiting === 0) report.ms = Date.now() - started;
          }
        }),
      );
      const result = () => {
        const seen = new Set<string>();
        const streams = answers
          .flatMap((a) => a ?? [])
          .filter((s) => !seen.has(sourceKey(s)) && seen.add(sourceKey(s)))
          .map((s): Candidate => ({ ...s, source: addon.name }));
        return {
          streams,
          report: {
            ...report,
            count: streams.length,
            ms: waiting ? Date.now() - started : report.ms,
            error: report.error ?? (waiting ? 'still answering' : null),
          },
        };
      };
      return { done, result };
    });

  const snapshot = (): SourceSearch => {
    const results = asked.map((a) => a.result());
    return {
      streams: results.flatMap((r) => r.streams),
      reports: results.map((r) => r.report),
    };
  };
  let finished = false;
  const all = Promise.all(asked.map((a) => a.done)).then(() => {
    finished = true;
    return snapshot();
  });
  if (options.graceMs === undefined) return all;
  await Promise.race([all, firstSources.then(() => sleep(options.graceMs!, opts.signal))]);
  return finished ? all : { ...snapshot(), late: all };
}
