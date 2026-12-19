/**
 * The BitTorrent side: one WebTorrent client, torrents opened on demand from an
 * info hash (what Torrentio returns), and dropped again when nobody streams them.
 */
import { rm } from 'node:fs/promises';
import path from 'node:path';
import type WebTorrentClient from 'webtorrent';
import type { Torrent, TorrentFile } from 'webtorrent';
import { config } from './config.ts';
import { StreamError } from './errors.ts';
import { log } from './log.ts';

// Only loaded when torrents are on: with TORRENTS=off nothing of it is ever started.
const WebTorrent = config.torrents ? (await import('webtorrent')).default : null;

/** Used next to the trackers Torrentio lists, plus DHT. */
const FALLBACK_TRACKERS = [
  'udp://tracker.opentrackr.org:1337/announce',
  'udp://open.stealth.si:80/announce',
  'udp://tracker.torrent.eu.org:451/announce',
  'udp://exodus.desync.com:6969/announce',
  'udp://open.demonii.com:1337/announce',
  'udp://explodie.org:6969/announce',
];

const BASE32 = 'abcdefghijklmnopqrstuvwxyz234567';

/** 40-char hex info hash in lower case (base32 hashes are converted), or null. */
export function normalizeInfoHash(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const s = raw.trim().toLowerCase();
  if (/^[a-f0-9]{40}$/.test(s)) return s;
  if (!/^[a-z2-7]{32}$/.test(s)) return null;
  let bits = '';
  for (const ch of s) bits += BASE32.indexOf(ch).toString(2).padStart(5, '0');
  let hex = '';
  for (let i = 0; i < 160; i += 4) hex += parseInt(bits.slice(i, i + 4), 2).toString(16);
  return hex;
}

const isTracker = (t: unknown): t is string =>
  typeof t === 'string' && /^(udp|https?|wss?):\/\/[^\s]+$/i.test(t) && t.length < 500;

const VIDEO_EXT = /\.(mkv|mp4|m4v|avi|mov|webm|ts|m2ts|wmv|flv|mpg|mpeg)$/i;
export const isVideoFile = (name: string) => VIDEO_EXT.test(name);

type FileLike = Pick<TorrentFile, 'name' | 'path' | 'length'>;

/**
 * Which file to play: Torrentio's fileIdx, else the file named like its filename
 * hint, else the biggest video file. -1 when the torrent has no video at all.
 */
export function pickFile(
  files: FileLike[],
  fileIdx: number | null,
  filename?: string | null,
): number {
  if (
    fileIdx !== null &&
    fileIdx >= 0 &&
    fileIdx < files.length &&
    isVideoFile(files[fileIdx]!.name)
  )
    return fileIdx;
  if (filename) {
    const i = files.findIndex((f) => f.name === filename);
    if (i >= 0 && isVideoFile(files[i]!.name)) return i;
  }
  let best = -1;
  files.forEach((f, i) => {
    if (isVideoFile(f.name) && (best < 0 || f.length > files[best]!.length)) best = i;
  });
  return best;
}

type Entry = {
  torrent: Torrent;
  ready: Promise<Torrent>;
  /** Open streams someone is waiting on (the player, a conversion, a probe). */
  active: number;
  /**
   * Background readers (embedded subtitle extraction reads the whole file): they don't
   * keep a torrent from being closed to make room, or when nobody is watching.
   */
  background: number;
  lastUsed: number;
};

export type TorrentStats = {
  infoHash: string;
  ready: boolean;
  peers: number;
  downloadSpeed: number;
  uploadSpeed: number;
  downloaded: number;
  activeStreams: number;
};

export class TorrentEngine {
  readonly #client: WebTorrentClient | null;
  readonly #entries = new Map<string, Entry>();
  readonly #sweeper: NodeJS.Timeout;
  /** Called after a torrent is dropped (to stop background work on it). */
  onRemove: ((infoHash: string) => void) | null = null;

  constructor() {
    this.#client = WebTorrent
      ? new WebTorrent({
          maxConns: config.maxConns,
          uploadLimit: config.uploadLimitKBps > 0 ? config.uploadLimitKBps * 1024 : -1,
        })
      : null;
    this.#client?.on('error', (err: unknown) => log(`client error: ${String(err)}`));
    this.#sweeper = setInterval(() => this.#sweep(), 30_000);
    this.#sweeper.unref();
  }

  get size(): number {
    return this.#entries.size;
  }

  /** Opens the torrent (or reuses it) and resolves once its file list is known. */
  open(infoHash: string, trackers: string[] = []): Promise<Torrent> {
    if (!this.#client) {
      return Promise.reject(
        new StreamError('torrents_disabled', 501, 'Torrents are turned off on this server'),
      );
    }
    let entry = this.#entries.get(infoHash);
    if (!entry) {
      this.#makeRoom();
      entry = this.#add(infoHash, trackers);
    }
    entry.lastUsed = Date.now();
    return entry.ready;
  }

  /**
   * Marks a stream as reading from the torrent; call the returned function when it ends.
   * Background readers don't keep the torrent open when room is needed or it's idle.
   */
  acquire(infoHash: string, { background = false } = {}): () => void {
    const entry = this.#entries.get(infoHash);
    if (!entry) return () => {};
    const field = background ? 'background' : 'active';
    entry[field]++;
    entry.lastUsed = Date.now();
    let released = false;
    return () => {
      if (released) return;
      released = true;
      entry[field]--;
      if (!background) entry.lastUsed = Date.now();
    };
  }

  stats(infoHash: string): TorrentStats | null {
    const entry = this.#entries.get(infoHash);
    if (!entry) return null;
    const t = entry.torrent;
    return {
      infoHash,
      ready: t.ready,
      peers: t.numPeers,
      downloadSpeed: Math.round(t.downloadSpeed),
      uploadSpeed: Math.round(t.uploadSpeed),
      downloaded: t.downloaded,
      activeStreams: entry.active,
    };
  }

  /** Stops the torrent and deletes its downloaded data. */
  async remove(infoHash: string, reason: string): Promise<void> {
    const entry = this.#entries.get(infoHash);
    if (!entry) return;
    this.#entries.delete(infoHash);
    log(`drop ${infoHash} (${reason})`);
    if (!entry.torrent.destroyed) {
      await new Promise<void>((resolve) =>
        entry.torrent.destroy({ destroyStore: true }, (err) => {
          if (err) log(`drop ${infoHash} failed: ${err.message}`);
          resolve();
        }),
      );
    }
    await rm(path.join(config.dataDir, infoHash), { recursive: true, force: true }).catch(() => {});
    this.onRemove?.(infoHash);
  }

  async close(): Promise<void> {
    clearInterval(this.#sweeper);
    await Promise.allSettled(
      [...this.#entries.keys()].map((hash) => this.remove(hash, 'shutdown')),
    );
    const client = this.#client;
    if (client) await new Promise<void>((resolve) => client.destroy(() => resolve()));
  }

  #add(infoHash: string, trackers: string[]): Entry {
    const announce = [...new Set([...trackers.filter(isTracker), ...FALLBACK_TRACKERS])];
    log(`open ${infoHash} (${announce.length} trackers + DHT)`);
    const torrent = this.#client!.add(`magnet:?xt=urn:btih:${infoHash}`, {
      announce,
      path: path.join(config.dataDir, infoHash),
      destroyStoreOnDestroy: true,
      deselect: true,
      strategy: 'sequential',
    });

    const ready = new Promise<Torrent>((resolve, reject) => {
      if (torrent.ready) return resolve(torrent);
      const cleanup = () => {
        clearTimeout(timer);
        torrent.off('ready', onReady);
        torrent.off('error', onError);
      };
      const onReady = () => {
        cleanup();
        log(
          `ready ${infoHash}: "${torrent.name}", ${torrent.files.length} file(s), ${torrent.numPeers} peer(s)`,
        );
        resolve(torrent);
      };
      const onError = (err: unknown) => {
        cleanup();
        void this.remove(infoHash, 'error');
        reject(new StreamError('torrent_error', 502, `Torrent failed: ${String(err)}`));
      };
      const timer = setTimeout(() => {
        cleanup();
        void this.remove(infoHash, 'no metadata');
        reject(
          new StreamError(
            'metadata_timeout',
            504,
            `No peers sent the torrent's file list within ${Math.round(config.metadataTimeoutMs / 1000)} s`,
          ),
        );
      }, config.metadataTimeoutMs);
      torrent.once('ready', onReady);
      torrent.once('error', onError);
    });
    ready.catch(() => {}); // callers handle it; avoid an unhandled rejection

    const entry: Entry = { torrent, ready, active: 0, background: 0, lastUsed: Date.now() };
    this.#entries.set(infoHash, entry);
    return entry;
  }

  /** Closes the least recently used idle torrent when the limit is reached (background work doesn't count). */
  #makeRoom(): void {
    while (this.#entries.size >= config.maxTorrents) {
      const idle = [...this.#entries.entries()]
        .filter(([, e]) => e.active === 0)
        .sort(([, a], [, b]) => a.lastUsed - b.lastUsed)[0];
      if (!idle) {
        throw new StreamError(
          'too_many_streams',
          503,
          `Already streaming ${this.#entries.size} torrents; stop one and try again`,
        );
      }
      void this.remove(idle[0], 'making room');
    }
  }

  #sweep(): void {
    const now = Date.now();
    for (const [hash, e] of this.#entries) {
      if (e.active === 0 && now - e.lastUsed > config.idleTimeoutMs) void this.remove(hash, 'idle');
    }
  }
}
