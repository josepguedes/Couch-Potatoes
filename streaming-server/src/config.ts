import os from 'node:os';
import path from 'node:path';

const positive = (value: string | undefined, fallback: number): number => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

/** Everything is overridable with environment variables (see README.md). */
export const config = {
  /** 127.0.0.1 = only this computer. Use 0.0.0.0 to serve other devices on the network. */
  host: process.env.HOST || '127.0.0.1',
  port: positive(process.env.PORT, 8790),
  /** Torrent pieces are written here and deleted when the torrent is dropped. */
  dataDir: process.env.DATA_DIR || path.join(os.tmpdir(), 'couch-potatoes-streaming'),
  /**
   * `TORRENTS=off` turns BitTorrent off completely (the library is not even loaded): the
   * server then only works with direct links, e.g. debrid streams. Anything else = on.
   */
  torrents: !/^(off|0|false|no)$/i.test(process.env.TORRENTS ?? ''),
  /** Comma-separated list of web origins allowed to call the server, or `*`. */
  allowedOrigins: (process.env.ALLOWED_ORIGINS || '*')
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean),
  /** How long to look for peers before giving up on a torrent's metadata. */
  metadataTimeoutMs: positive(process.env.METADATA_TIMEOUT_MS, 60_000),
  /** A torrent nobody has streamed for this long is dropped (and its data deleted). */
  idleTimeoutMs: positive(process.env.IDLE_TIMEOUT_MS, 5 * 60_000),
  /** Torrents kept open at once; the least recently used idle one makes room. */
  maxTorrents: positive(process.env.MAX_TORRENTS, 4),
  maxConns: positive(process.env.MAX_CONNS, 55),
  /**
   * `REMOTE_CACHE=off`: ffmpeg reads files on other servers (debrid links) directly, instead of
   * through this server's kept copy of their start and end (see remote.ts).
   */
  remoteCache: !/^(off|0|false|no)$/i.test(process.env.REMOTE_CACHE ?? ''),
  /** Upload cap in KB/s (BitTorrent shares what it downloads). Unset = no cap. */
  uploadLimitKBps: positive(process.env.UPLOAD_LIMIT_KBPS, -1),
  /** Defaults to the binary from the ffmpeg-static package. */
  ffmpegPath: process.env.FFMPEG_PATH || null,
  hls: {
    segmentSeconds: 6,
    /**
     * `PLAYBACK_FIRST=off`: subtitle sync reads the film even while the video being watched is
     * short of data (see playbackNeeds in hls.ts).
     */
    playbackFirst: !/^(off|0|false|no)$/i.test(process.env.PLAYBACK_FIRST ?? ''),
    /** Set to `libx264` to never use the video chip (see encoder.ts). */
    videoEncoder: process.env.HLS_VIDEO_ENCODER || null,
    /** Null = chosen for this computer (see encoder.ts). */
    maxHeight: positive(process.env.HLS_MAX_HEIGHT, 0) || null,
    /** A conversion nobody has requested segments from for this long is stopped. */
    idleTimeoutMs: positive(process.env.HLS_IDLE_TIMEOUT_MS, 2 * 60_000),
  },
} as const;
