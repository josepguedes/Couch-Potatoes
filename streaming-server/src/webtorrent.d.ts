/** The subset of WebTorrent 3.x used by the server (the package ships no types). */
declare module 'webtorrent' {
  import type { EventEmitter } from 'node:events';
  import type { Readable } from 'node:stream';

  export interface TorrentFile {
    name: string;
    path: string;
    length: number;
    downloaded: number;
    progress: number;
    createReadStream(opts?: { start?: number; end?: number }): Readable;
  }

  export interface Torrent extends EventEmitter {
    infoHash: string;
    name: string;
    ready: boolean;
    destroyed: boolean;
    files: TorrentFile[];
    length: number;
    numPeers: number;
    downloadSpeed: number;
    uploadSpeed: number;
    downloaded: number;
    uploaded: number;
    progress: number;
    destroy(opts?: { destroyStore?: boolean }, cb?: (err?: Error | null) => void): void;
  }

  export interface TorrentOptions {
    announce?: string[];
    path?: string;
    destroyStoreOnDestroy?: boolean;
    /** Start with nothing selected: only pieces that streams read get downloaded. */
    deselect?: boolean;
    strategy?: 'sequential' | 'rarest';
  }

  export interface ClientOptions {
    maxConns?: number;
    uploadLimit?: number;
    downloadLimit?: number;
  }

  export default class WebTorrent extends EventEmitter {
    constructor(opts?: ClientOptions);
    torrents: Torrent[];
    add(torrentId: string, opts?: TorrentOptions): Torrent;
    destroy(cb?: (err?: Error | null) => void): void;
  }
}

declare module 'ffmpeg-static' {
  const path: string | null;
  export default path;
}
