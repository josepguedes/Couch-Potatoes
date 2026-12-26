/**
 * Torrent playback goes through the Couch Potatoes streaming server (streaming-server/):
 * it downloads the torrent Torrentio found with WebTorrent, serves the video over HTTP
 * (with Range, so playback starts early and seeking works), and converts formats the
 * browser can't decode (e.g. MKV with AC3/DTS, HEVC) to HLS with ffmpeg.
 * Stremio is not involved at any step.
 *
 * By default it runs on this computer at http://127.0.0.1:8790; the family can host it
 * on an always-on machine and set VITE_STREAMING_SERVER_URL. Each browser may override
 * the address; it is stored only in that browser.
 */
import { inDesktopApp } from '@/lib/desktop';
import { env } from '@/lib/env';
import {
  DEVICE_SERVER,
  deviceHash,
  deviceProbe,
  deviceSrc,
  deviceSupported,
  deviceSync,
  isDeviceServer,
} from '@/features/player/ondevice';

const KEY = 'cp.streamingServer';
const LOCAL_SERVER = 'http://127.0.0.1:8790';
/**
 * The installed app runs its own server on this computer, so it always uses that one:
 * the hosted address (VITE_STREAMING_SERVER_URL) is for people using the website.
 */
export const DEFAULT_SERVER = inDesktopApp
  ? LOCAL_SERVER
  : (env.streamingServerUrl ?? LOCAL_SERVER);
/** The Stremio app's local server: an address saved by older versions is ignored. */
const STREMIO_PORT = /:11470(\/|$)/;

/**
 * Outside the desktop app the phone plays the video itself, with ffmpeg in the page, and no
 * streaming server: even when the site has one set, because nobody keeps a computer on for it.
 * (An address typed in the settings of this browser still wins.)
 */
const DEVICE_DEFAULT = !inDesktopApp && deviceSupported();
const FALLBACK_SERVER = DEVICE_DEFAULT ? DEVICE_SERVER : DEFAULT_SERVER;

/** An address that only means something on the computer it is typed on. */
const ownComputer = (url: string) =>
  /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:|\/|$)/i.test(url);

/** Why this page talks to the server it does (for the diagnostics): no addresses, only the kind. */
export function serverMode(): string {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(KEY);
  } catch {
    // private mode
  }
  return [
    `on-device by default: ${DEVICE_DEFAULT}`,
    `server set for the site: ${Boolean(env.streamingServerUrl)}`,
    `address saved in this browser: ${saved ? (ownComputer(saved) ? 'this computer only' : 'yes') : 'no'}`,
  ].join('\n');
}

export function getServerUrl(): string {
  try {
    const saved = localStorage.getItem(KEY);
    // A phone can't reach a server "on this computer": that is the phone itself.
    if (saved && DEVICE_DEFAULT && ownComputer(saved)) return FALLBACK_SERVER;
    return saved && !STREMIO_PORT.test(saved) ? saved : FALLBACK_SERVER;
  } catch {
    return FALLBACK_SERVER;
  }
}

export function setServerUrl(url: string): void {
  const clean = url.trim().replace(/\/+$/, '');
  try {
    if (!clean || clean === FALLBACK_SERVER) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, clean);
  } catch {
    // private mode: keep the default
  }
}

export function isValidServerUrl(url: string): boolean {
  try {
    const u = new URL(url.trim());
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

const base = (server: string) => server.replace(/\/+$/, '');

/** True when our streaming server answers. */
export async function checkServer(server: string): Promise<boolean> {
  if (isDeviceServer(server)) return deviceSupported();
  try {
    const res = await fetch(`${base(server)}/health`, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) return false;
    const body = (await res.json()) as { name?: unknown };
    return body.name === 'couch-potatoes-streaming';
  } catch {
    return false;
  }
}

/** What ffmpeg found in the file (null when the server couldn't read it in time). */
export type MediaInfo = {
  container: string;
  durationSec: number | null;
  video: {
    codec: string;
    pixFmt: string | null;
    width: number;
    height: number;
    /** Frames per second (newer servers only). */
    fps?: number | null;
  } | null;
  /** `lang` is the file's tag ("eng"…); older servers don't send it. */
  audio: { codec: string; channels: number; lang?: string | null }[];
  /** Text subtitle tracks inside the file (older servers don't send them). */
  subtitles?: EmbeddedSubtitle[];
};

export type EmbeddedSubtitle = {
  index: number;
  lang: string;
  codec: string;
  title: string | null;
  forced: boolean;
};

export type TorrentStream = { url: string; fileName: string; media: MediaInfo | null };

/** A failure the server explained, e.g. `metadata_timeout` when no peers answered. */
export class StreamingServerError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

export type TorrentRef = { infoHash: string; fileIdx: number | null; trackers: string[] };
export type TorrentCandidate = TorrentRef & { filename?: string | null };

async function postTorrent(
  server: string,
  path: string,
  payload: unknown,
  signal?: AbortSignal,
): Promise<TorrentStream & { infoHash: string }> {
  if (isDeviceServer(server))
    throw new StreamingServerError(
      'device',
      'Torrents need the computer app or a streaming server',
    );
  const timeout = AbortSignal.timeout(90_000);
  const res = await fetch(`${base(server)}${path}`, {
    method: 'POST',
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const body = (await res.json().catch(() => ({}))) as {
    infoHash?: string;
    streamPath?: string;
    file?: { name?: string };
    media?: MediaInfo | null;
    error?: string;
    message?: string;
  };
  if (!res.ok || !body.streamPath) {
    throw new StreamingServerError(
      body.error ?? 'server_error',
      body.message ?? `Streaming server error (${res.status})`,
    );
  }
  return {
    infoHash: (body.infoHash ?? '').toLowerCase(),
    url: `${base(server)}${body.streamPath}`,
    fileName: body.file?.name ?? '',
    media: body.media ?? null,
  };
}

/**
 * Opens the torrent on the server (it finds peers and reads the file list) and
 * returns the HTTP URL of the video file plus its codecs.
 */
export async function torrentStreamUrl(
  server: string,
  torrent: TorrentRef,
  signal?: AbortSignal,
  filename?: string,
): Promise<TorrentStream> {
  const { url, fileName, media } = await postTorrent(
    server,
    '/torrents',
    { ...torrent, filename: filename ?? null },
    signal,
  );
  return { url, fileName, media };
}

/**
 * Opens a few equally good torrents at once on the server and returns whichever is
 * ready first with the most peers (`infoHash` says which). Falls back to opening
 * only the first one on servers that predate racing.
 */
export async function raceTorrents(
  server: string,
  candidates: TorrentCandidate[],
  signal?: AbortSignal,
): Promise<TorrentStream & { infoHash: string }> {
  const payload = candidates.map((c) => ({ ...c, filename: c.filename ?? null }));
  try {
    return await postTorrent(server, '/torrents/race', { candidates: payload }, signal);
  } catch (err) {
    if (!(err instanceof StreamingServerError) || err.code !== 'not_found') throw err;
    const first = payload[0]!;
    const r = await postTorrent(server, '/torrents', first, signal);
    return { ...r, infoHash: r.infoHash || first.infoHash };
  }
}

/** Codecs and subtitle tracks of any stream the server can read (null if unknown). */
export async function probeMedia(
  server: string,
  mediaUrl: string,
  signal?: AbortSignal,
): Promise<MediaInfo | null> {
  if (isDeviceServer(server)) return deviceProbe(mediaUrl);
  const res = await fetch(`${base(server)}/probe?src=${encodeURIComponent(mediaUrl)}`, { signal });
  if (!res.ok) return null;
  return ((await res.json()) as { media?: MediaInfo | null }).media ?? null;
}

export type AudioSync = {
  /** Video time = subtitle time × scale + offset. */
  scale: number;
  offset: number;
  /** Share of the sampled clips that agree (0–1). */
  confidence: number;
  windows: number;
  /** The delay changes along the film: from each video time on (newer servers). */
  parts?: { from: number; offset: number }[];
  /**
   * The lines asked about fit nowhere and this one of the `alternatives` does: the timing is
   * that file's (the one asked about often belongs to another episode).
   */
  alternative?: number;
  /**
   * Exact video times of lines of the stretch, from a subtitle track inside the file:
   * [start of the line in the file, start, end].
   */
  lines?: [number, number, number][];
};

/**
 * Asks the server to fit subtitle lines to the speech in the film's audio (it samples
 * a few clips). Null when it couldn't tell; throws when the server can't do it at all.
 */
export async function syncToAudio(
  server: string,
  mediaUrl: string,
  cues: { start: number; end: number }[],
  signal?: AbortSignal,
  audioIndex = 0,
  /** Listen to more of the film when the first clips don't settle it. */
  thorough = false,
  /** The connection can take several clips at once. */
  fast = false,
  /** Only a first estimate, from audio the server has already converted: ready in seconds. */
  quick = false,
  /** With `quick`: the video time to measure at (where the viewer is). */
  at?: number,
  /** With `at`: the delay known to hold just before there (lets the server find a cut). */
  prior?: number,
  /** With `quick`: the video is played as it is (not converted), so the server reads the file. */
  direct = false,
  /** With `quick`: the other files in the language, fitted when these lines fit nowhere. */
  alternatives: { start: number; end: number }[][] = [],
  /** On the device: the film plays on a television, so nothing of it is being read here. */
  elsewhere = false,
): Promise<AudioSync | null> {
  // On the device what is measured is what has been read of the video, around the viewer.
  if (isDeviceServer(server))
    return quick
      ? deviceSync(
          mediaUrl,
          cues,
          at,
          alternatives,
          signal,
          prior,
          thorough,
          elsewhere ? Math.max(0, audioIndex) : undefined,
        )
      : null;
  const pairs = (list: { start: number; end: number }[]) =>
    list.map((c) => [Math.round(c.start * 100) / 100, Math.round(c.end * 100) / 100]);
  const timeout = AbortSignal.timeout(360_000);
  const res = await fetch(`${base(server)}/subtitles/sync`, {
    method: 'POST',
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      src: mediaUrl,
      audio: audioIndex,
      thorough,
      fast,
      quick,
      ...(direct ? { direct } : {}),
      ...(at === undefined ? {} : { at: Math.round(at) }),
      ...(prior === undefined ? {} : { prior }),
      cues: pairs(cues),
      ...(alternatives.length ? { alternatives: alternatives.map(pairs) } : {}),
    }),
  });
  if (!res.ok)
    throw new StreamingServerError('sync_failed', `Streaming server error (${res.status})`);
  const body = (await res.json().catch(() => ({}))) as { result?: AudioSync | null };
  const r = body.result;
  return r && Number.isFinite(r.scale) && Number.isFinite(r.offset) ? r : null;
}

/** Has the server hear the audio around `at` already, for the sync that will be asked for. */
export async function listenAhead(
  server: string,
  mediaUrl: string,
  audioIndex: number,
  at: number,
  signal: AbortSignal,
): Promise<void> {
  const q = new URLSearchParams({ src: mediaUrl, audio: `${audioIndex}`, at: `${Math.round(at)}` });
  await fetch(`${base(server)}/subtitles/listen?${q}`, { method: 'POST', signal }).catch(() => {});
}

export type FileHash = { hash: string; size: number };

/**
 * OpenSubtitles movie hash + size of a stream, read by the server (128 KiB of the
 * file). Subtitle addons use it to return subtitles made for this exact file.
 */
export async function fileHash(
  server: string,
  mediaUrl: string,
  signal?: AbortSignal,
): Promise<FileHash | null> {
  if (isDeviceServer(server)) return deviceHash(mediaUrl, signal);
  const timeout = AbortSignal.timeout(10_000);
  const res = await fetch(`${base(server)}/hash?src=${encodeURIComponent(mediaUrl)}`, {
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  }).catch(() => null);
  if (!res?.ok) return null;
  const body = (await res.json().catch(() => null)) as Partial<FileHash> | null;
  return body && typeof body.hash === 'string' && /^[0-9a-f]{16}$/.test(body.hash) && body.size
    ? { hash: body.hash, size: body.size }
    : null;
}

/** The file as it is, by way of the server, which keeps what is read for the subtitle sync. */
export const watchUrl = (server: string, mediaUrl: string) =>
  `${base(server)}/watch?src=${encodeURIComponent(mediaUrl)}`;

/** Black bars inside the picture (share of each side), measured around `at` or along the film. */
export async function pictureBars(
  server: string,
  mediaUrl: string,
  at: number,
  signal?: AbortSignal,
): Promise<{ x: number; y: number } | null> {
  if (isDeviceServer(server)) return null;
  const res = await fetch(
    `${base(server)}/bars?src=${encodeURIComponent(mediaUrl)}&at=${Math.round(at)}`,
    { signal },
  );
  if (!res.ok) return null;
  return ((await res.json()) as { bars?: { x: number; y: number } | null }).bars ?? null;
}

/** WebVTT of a subtitle track inside the video, extracted by the server. */
export function embeddedSubtitleUrl(server: string, mediaUrl: string, index: number): string {
  return `${base(server)}/subtitles/embedded?src=${encodeURIComponent(mediaUrl)}&index=${index}`;
}

export const isEmbeddedSubtitleUrl = (url: string) => /\/subtitles\/embedded\?/.test(url);

/** Codecs of a torrent file, for when they weren't known yet when it was opened. */
export async function torrentMedia(
  streamUrl: string,
  signal?: AbortSignal,
): Promise<MediaInfo | null> {
  const res = await fetch(streamUrl.replace(/\/stream$/, '/media'), { signal });
  if (!res.ok) return null;
  return ((await res.json()) as { media?: MediaInfo | null }).media ?? null;
}

export type TorrentStats = { peers: number; downloadSpeed: number; downloaded: number };

export async function torrentStats(
  server: string,
  infoHash: string,
  signal?: AbortSignal,
): Promise<TorrentStats | null> {
  const res = await fetch(`${base(server)}/torrents/${infoHash}/stats`, { signal });
  return res.ok ? ((await res.json()) as TorrentStats) : null;
}

/** HLS (H.264/AAC) version of any media URL, converted by the server. */
export function transcodeUrl(server: string, mediaUrl: string, audioIndex = 0): string {
  if (isDeviceServer(server)) return deviceSrc(mediaUrl, audioIndex);
  const audio = audioIndex > 0 ? `&audio=${audioIndex}` : '';
  return `${base(server)}/hls/master.m3u8?src=${encodeURIComponent(mediaUrl)}${audio}`;
}

/** Subtitle file fetched through the server (for hosts that don't allow CORS). */
export function subtitleProxyUrl(server: string, url: string): string {
  return `${base(server)}/subtitles?url=${encodeURIComponent(url)}`;
}

const WEB_AUDIO = new Set(['aac', 'mp3', 'opus', 'vorbis', 'flac']);
const WEB_VIDEO = new Set(['h264', 'vp8', 'vp9', 'av1']);

/**
 * Should the file be converted before this browser can play it? Unknown → no:
 * the player still falls back to conversion if decoding fails.
 */
export function needsConversion(
  media: MediaInfo | null,
  support: { canPlayHevc: boolean; canPlaySurround: boolean; canPlayMatroska: boolean },
  /** Audio track to play (the original-language one); a browser plays only the first. */
  audioIndex = 0,
): boolean {
  if (!media?.video) return false;
  if (audioIndex > 0) return true;
  const { codec, pixFmt } = media.video;
  if (codec === 'hevc' ? !support.canPlayHevc : !WEB_VIDEO.has(codec)) return true;
  // 10-bit or 4:2:2/4:4:4 H.264 doesn't decode in browsers.
  if (codec === 'h264' && pixFmt && !/^yuvj?420p$/.test(pixFmt)) return true;
  const audio = media.audio[0]?.codec;
  if (audio && !WEB_AUDIO.has(audio)) {
    const surround = audio === 'ac3' || audio === 'eac3';
    if (!(surround && support.canPlaySurround)) return true;
  }
  const c = media.container;
  if (c.startsWith('matroska')) return !support.canPlayMatroska;
  return !/mp4|mov|webm/.test(c);
}
