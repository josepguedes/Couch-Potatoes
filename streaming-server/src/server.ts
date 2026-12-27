/**
 * Couch Potatoes streaming server: turns the torrents Torrentio lists into video
 * the web player can play. No Stremio involved.
 *
 *   POST /torrents                         { infoHash, trackers?, fileIdx?, filename? } → file + media info
 *   POST /torrents/race                    { candidates: [same as above, up to 3] } → the fastest one
 *   GET  /torrents/:hash/stats             peers / speed while connecting or buffering
 *   GET  /torrents/:hash/files/:idx/stream the video, with HTTP Range (progressive + seeking)
 *   GET  /torrents/:hash/files/:idx/media  its codecs (waits for the probe)
 *   GET  /hls/master.m3u8?src=…            HLS (H.264/AAC) conversion of a stream or URL
 *   GET  /hls/:key/seg-:n.ts               its segments, converted on demand
 *   GET  /live/master.m3u8?src=…           live TV channel as a live HLS playlist
 *   GET  /live/:key/seg-:n.ts              its segments
 *   POST /live/check                       { channels: [{ src, ua?, referer? }] } → which are on air
 *   GET  /probe?src=…                      codecs and subtitle tracks of a stream or URL
 *   POST /subtitles/sync                   { src, cues: [[start, end]…] } → speed + delay that fit the film's speech
 *   GET  /watch?src=…                      the file as it is, for the player: shares what it reads with the sync
 *   GET  /bars?src=…&at=…                  black bars inside the picture (share of each side)
 *   GET  /hash?src=…                       OpenSubtitles movie hash + size (finds subtitles made for this file)
 *   GET  /subtitles?url=…                  subtitle file proxy (for hosts without CORS)
 *   GET  /subtitles/embedded?src=…&index=N a subtitle track inside the video, as WebVTT
 *   GET  /health
 */
import { createReadStream } from 'node:fs';
import { mkdir, readdir, rename, rm } from 'node:fs/promises';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { findBars, type Bars } from './bars.ts';
import { detectEncoder } from './encoder.ts';
import { config } from './config.ts';
import { normalizeInfoHash, pickFile, TorrentEngine } from './engine.ts';
import { StreamError } from './errors.ts';
import { hashUrl } from './hash.ts';
import { HlsManager, QUICK_MAX_SEGMENTS } from './hls.ts';
import { cors, parseRange, readJson, sendError, sendJson } from './http.ts';
import { checkChannels, LiveManager } from './live.ts';
import { log } from './log.ts';
import { assertPublicUrl } from './netguard.ts';
import { ffmpegPath, mimeOf, probe, timingTrack, type MediaInfo } from './media.ts';
import { localUrl, remoteFile, serveRemote, setPlayerShort } from './remote.ts';
import { directUrl } from './resolve.ts';
import { SubtitleExtractor } from './subs.ts';
import {
  listenAhead,
  quickSync,
  quickSyncDirect,
  REF_ALONE_SEC,
  REF_MIN_SEC,
  refAnswer,
  refCuesOf,
  stopIdleSync,
  syncSubtitles,
  type Cue,
} from './sync.ts';

const SEG = config.hls.segmentSeconds;
/** The lines of the file's own track are looked at from a little before where the viewer is. */
const REF_BEFORE_SEC = 10;

const VERSION = '1.0.0';
const engine = new TorrentEngine();
const hls = new HlsManager();
const live = new LiveManager();
const subs = new SubtitleExtractor();
// A dropped torrent takes its background subtitle extraction with it.
engine.onRemove = (hash) => void subs.stopTorrent(hash);

const localHost = config.host === '0.0.0.0' || config.host === '::' ? '127.0.0.1' : config.host;
/** How ffmpeg reaches this server's own streams. */
const localBase = `http://${localHost.includes(':') ? `[${localHost}]` : localHost}:${config.port}`;
const streamPath = (hash: string, idx: number) => `/torrents/${hash}/files/${idx}/stream`;
const STREAM_PATH_RE = /^\/torrents\/([a-f0-9]{40})\/files\/(\d+)\/stream$/;

const requireHash = (raw: string | undefined): string => {
  const hash = normalizeInfoHash(raw);
  if (!hash) throw new StreamError('bad_info_hash', 400, 'Invalid info hash');
  return hash;
};

// ─── Routes ───────────────────────────────────────────────────────────────────

async function openTorrent(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const body = (await readJson(req)) as Record<string, unknown>;
  const hash = requireHash(body.infoHash as string | undefined);
  const trackers = Array.isArray(body.trackers)
    ? body.trackers.filter((t): t is string => typeof t === 'string')
    : [];
  const fileIdx = Number.isInteger(body.fileIdx) ? (body.fileIdx as number) : null;
  const filename = typeof body.filename === 'string' ? body.filename : null;

  const torrent = await engine.open(hash, trackers);
  sendJson(res, 200, await describeTorrent(hash, torrent, fileIdx, filename));
}

type Opened = Awaited<ReturnType<TorrentEngine['open']>>;

async function describeTorrent(
  hash: string,
  torrent: Opened,
  fileIdx: number | null,
  filename: string | null,
) {
  const idx = pickFile(torrent.files, fileIdx, filename);
  if (idx < 0) throw new StreamError('no_video_file', 422, 'This torrent has no video file');
  const file = torrent.files[idx]!;

  // Read the codecs so the player can ask for HLS straight away when the browser can't
  // decode the file. Not fatal: the player falls back to HLS on a decode error anyway.
  // Wait briefly so a slow swarm doesn't delay the start; probing goes on in the
  // background and the player can ask again at /media.
  const media = await Promise.race([
    probeFile(hash, idx),
    new Promise<null>((r) => setTimeout(() => r(null), PROBE_WAIT_MS)),
  ]);
  return {
    infoHash: hash,
    name: torrent.name,
    fileIdx: idx,
    file: { name: file.name, length: file.length },
    streamPath: streamPath(hash, idx),
    media,
  };
}

const PROBE_WAIT_MS = 5_000;

// ─── Racing torrents ──────────────────────────────────────────────────────────

type RaceCandidate = {
  hash: string;
  trackers: string[];
  fileIdx: number | null;
  filename: string | null;
};
/** After the first torrent is ready, how long the others get to catch up. */
const RACE_GRACE_MS = 1_500;
const RACE_REUSE_MS = 3 * 60_000;
const races = new Map<
  string,
  { at: number; winner: Promise<RaceCandidate & { torrent: Opened }> }
>();

function parseCandidate(raw: unknown): RaceCandidate | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const hash = normalizeInfoHash(o.infoHash);
  if (!hash) return null;
  return {
    hash,
    trackers: Array.isArray(o.trackers)
      ? o.trackers.filter((t): t is string => typeof t === 'string')
      : [],
    fileIdx: Number.isInteger(o.fileIdx) ? (o.fileIdx as number) : null,
    filename: typeof o.filename === 'string' ? o.filename : null,
  };
}

/**
 * Opens a few equally good torrents at once and keeps the one that is ready first
 * with the most peers (earlier candidates win ties: the player ranked them). The
 * others are dropped so they don't steal bandwidth.
 */
async function race(cands: RaceCandidate[]): Promise<RaceCandidate & { torrent: Opened }> {
  type Ready = RaceCandidate & { torrent: Opened; order: number };
  const ready: Ready[] = [];
  const opened = cands.map((c, order) =>
    Promise.resolve()
      .then(() => engine.open(c.hash, c.trackers))
      .then((torrent) => {
        if (pickFile(torrent.files, c.fileIdx, c.filename) < 0)
          throw new StreamError('no_video_file', 422, 'This torrent has no video file');
        const r = { ...c, torrent, order };
        ready.push(r);
        return r;
      }),
  );
  try {
    await Promise.any(opened);
  } catch {
    // Every candidate failed: report the first one's reason.
    await opened[0];
  }
  await Promise.race([
    Promise.allSettled(opened),
    new Promise((r) => setTimeout(r, RACE_GRACE_MS)),
  ]);
  const score = (r: Ready) => r.torrent.numPeers + (cands.length - r.order) * 3;
  const winner = [...ready].sort((a, b) => score(b) - score(a))[0]!;
  for (const c of cands) {
    if (c.hash === winner.hash) continue;
    if ((engine.stats(c.hash)?.activeStreams ?? 0) === 0) void engine.remove(c.hash, 'lost race');
  }
  log(
    `race: ${winner.hash} won (${winner.torrent.numPeers} peers, ${ready.length}/${cands.length} ready)`,
  );
  return winner;
}

async function raceTorrents(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const body = (await readJson(req)) as { candidates?: unknown };
  const seen = new Set<string>();
  const cands = (Array.isArray(body.candidates) ? body.candidates : [])
    .map(parseCandidate)
    .filter((c): c is RaceCandidate => c !== null && !seen.has(c.hash) && Boolean(seen.add(c.hash)))
    // Leave room for a torrent that may still be playing.
    .slice(0, Math.max(1, Math.min(3, config.maxTorrents - 1)));
  if (!cands.length) throw new StreamError('bad_info_hash', 400, 'No valid candidates');

  // The details page warms the same race up when Play is hovered: reuse its result.
  const key = cands.map((c) => c.hash).join(',');
  const prev = races.get(key);
  let winner: Awaited<ReturnType<typeof race>> | null = null;
  if (prev && Date.now() - prev.at < RACE_REUSE_MS) {
    winner = await prev.winner.catch(() => null);
    if (winner && !engine.stats(winner.hash)) winner = null;
  }
  if (!winner) {
    const p = race(cands);
    races.set(key, { at: Date.now(), winner: p });
    p.catch(() => races.delete(key));
    winner = await p;
  }
  for (const [k, v] of races) if (Date.now() - v.at > RACE_REUSE_MS) races.delete(k);
  const torrent = await engine.open(winner.hash);
  sendJson(res, 200, await describeTorrent(winner.hash, torrent, winner.fileIdx, winner.filename));
}

/** Codecs of a torrent file; null when ffmpeg is missing or couldn't read it. */
function probeFile(hash: string, idx: number): Promise<MediaInfo | null> {
  if (!ffmpegPath) return Promise.resolve(null);
  return probe(localBase + streamPath(hash, idx), 45_000).catch((err: unknown) => {
    log(`probe ${hash}/${idx} failed: ${err instanceof Error ? err.message : String(err)}`);
    return null;
  });
}

async function fileMedia(res: ServerResponse, hash: string, idx: number): Promise<void> {
  const torrent = await engine.open(hash);
  if (!torrent.files[idx]) throw new StreamError('not_found', 404, 'No such file in this torrent');
  sendJson(res, 200, { media: await probeFile(hash, idx) });
}

async function streamFile(
  req: IncomingMessage,
  res: ServerResponse,
  hash: string,
  idx: number,
  background = false,
): Promise<void> {
  const torrent = await engine.open(hash); // reopens it if it was dropped (e.g. after a restart)
  const file = torrent.files[idx];
  if (!file) throw new StreamError('not_found', 404, 'No such file in this torrent');

  const range = parseRange(req.headers.range, file.length);
  const start = range?.start ?? 0;
  const end = range?.end ?? file.length - 1;
  const headers: Record<string, string | number> = {
    'Content-Type': mimeOf(file.name),
    'Accept-Ranges': 'bytes',
    'Content-Length': end - start + 1,
    'Cache-Control': 'no-store',
  };
  if (range) headers['Content-Range'] = `bytes ${start}-${end}/${file.length}`;
  res.writeHead(range ? 206 : 200, headers);
  if (req.method === 'HEAD') return void res.end();

  const release = engine.acquire(hash, { background });
  const stream = file.createReadStream({ start, end });
  res.once('close', () => {
    stream.destroy();
    release();
  });
  try {
    await pipeline(stream, res);
  } catch (err) {
    // The player closes connections all the time (seeking, buffering ahead): that's normal.
    const code = (err as NodeJS.ErrnoException).code;
    if (code !== 'ERR_STREAM_PREMATURE_CLOSE' && !res.destroyed)
      log(`stream ${hash}/${idx}: ${String(err)}`);
  } finally {
    release();
  }
}

/** `src` may be one of our own torrent streams (any host) or another http(s) URL. */
async function hlsInput(src: string | null): Promise<string> {
  if (!src) throw new StreamError('bad_src', 400, 'Missing src');
  let url: URL;
  try {
    url = new URL(src, localBase);
  } catch {
    throw new StreamError('bad_src', 400, 'Invalid src');
  }
  const own = STREAM_PATH_RE.exec(url.pathname);
  if (own) {
    await engine.open(own[1]!);
    return localBase + url.pathname;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:')
    throw new StreamError('bad_src', 400, 'Invalid src');
  await assertPublicUrl(url);
  return url.toString();
}

async function hlsPlaylist(
  res: ServerResponse,
  src: string | null,
  audio: string | null,
): Promise<void> {
  const audioIndex = Math.min(31, Math.max(0, Math.trunc(Number(audio)) || 0));
  const session = await hls.open(await hlsInput(src), audioIndex);
  session.lastAccess = Date.now();
  const body = session.playlist();
  res.writeHead(200, {
    'Content-Type': 'application/vnd.apple.mpegurl',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

async function hlsSegment(res: ServerResponse, key: string, n: number): Promise<void> {
  const session = await hls.get(key);
  if (!session) throw new StreamError('not_found', 404, 'Conversion not found (expired?)');
  const ctrl = new AbortController();
  res.once('close', () => ctrl.abort());
  const own = STREAM_PATH_RE.exec(new URL(session.input).pathname);
  const release = own ? engine.acquire(own[1]!) : () => {};
  try {
    const file = await session.segment(n, ctrl.signal);
    res.writeHead(200, { 'Content-Type': 'video/mp2t', 'Cache-Control': 'no-store' });
    await pipeline(createReadStream(file), res);
  } finally {
    release();
  }
}

/** A header value from the query: one short line, nothing that could add another header. */
const headerValue = (v: string | null): string | undefined =>
  v && v.length <= 300 && /^[\x20-\x7e]+$/.test(v) ? v : undefined;

async function livePlaylist(
  res: ServerResponse,
  src: string | null,
  ua: string | null,
  referer: string | null,
): Promise<void> {
  const ctrl = new AbortController();
  res.once('close', () => ctrl.abort());
  const session = await live.open(await hlsInput(src), {
    userAgent: headerValue(ua),
    referer: headerValue(referer),
  });
  const body = await session.playlist(ctrl.signal);
  session.lastAccess = Date.now();
  res.writeHead(200, {
    'Content-Type': 'application/vnd.apple.mpegurl',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

/** { channels: [{ src, ua?, referer? }] } → which ones are on air (up to 24 per request). */
async function liveCheck(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const body = (await readJson(req)) as { channels?: unknown };
  const list = Array.isArray(body.channels) ? body.channels.slice(0, 24) : [];
  const channels = list.flatMap((c: { src?: unknown; ua?: unknown; referer?: unknown }) => {
    if (!c || typeof c.src !== 'string' || !/^https?:\/\//i.test(c.src)) return [];
    return [
      {
        src: c.src,
        headers: {
          userAgent: headerValue(typeof c.ua === 'string' ? c.ua : null),
          referer: headerValue(typeof c.referer === 'string' ? c.referer : null),
        },
      },
    ];
  });
  sendJson(res, 200, { results: await checkChannels(channels) });
}

async function liveSegment(res: ServerResponse, key: string, n: number): Promise<void> {
  const file = live.segment(key, n);
  res.writeHead(200, { 'Content-Type': 'video/mp2t', 'Cache-Control': 'no-store' });
  await pipeline(createReadStream(file), res);
}

async function probeSource(res: ServerResponse, src: string | null): Promise<void> {
  const input = await hlsInput(src);
  if (!ffmpegPath) return sendJson(res, 200, { media: null });
  const media = await probe(input, 45_000).catch(() => null);
  sendJson(res, 200, { media });
}

const barsSeen = new Map<string, Bars>();

async function pictureBars(res: ServerResponse, src: string | null, at: number): Promise<void> {
  const input = await hlsInput(src);
  if (!ffmpegPath) return sendJson(res, 200, { bars: null });
  let bars = barsSeen.get(input) ?? null;
  if (!bars) {
    const own = STREAM_PATH_RE.exec(new URL(input).pathname);
    const length = (await probe(input, 45_000).catch(() => null))?.durationSec ?? 0;
    // A torrent is only looked at around what is being watched: elsewhere it would have to be
    // downloaded out of turn.
    const moments = own
      ? [0, 15, 30, 45].map((s) => Math.max(0, Math.min(at + s, (length || Infinity) - 5)))
      : [0.12, 0.7, 0.3, 0.85, 0.5].map((share) => share * (length || 1200));
    const release = own ? engine.acquire(own[1]!, { background: true }) : () => {};
    try {
      bars = await findBars(
        own ? `${input}?bg=1` : await localUrl(await directUrl(input), true),
        moments,
      );
    } finally {
      release();
    }
    if (bars) {
      if (barsSeen.size > 200) barsSeen.clear();
      barsSeen.set(input, bars);
    }
  }
  sendJson(res, 200, { bars });
}

async function fileHash(res: ServerResponse, src: string | null): Promise<void> {
  const input = await hlsInput(src);
  try {
    sendJson(res, 200, await hashUrl(input));
  } catch (err) {
    throw new StreamError(
      'hash_failed',
      502,
      `Could not read the file: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}

/** Starts hearing the audio where the video will begin; the sync asked for next finds it there. */
async function subtitleListen(res: ServerResponse, query: URLSearchParams): Promise<void> {
  const abort = new AbortController();
  res.on('close', () => abort.abort());
  const input = await hlsInput(query.get('src'));
  const track = Math.min(31, Math.max(0, Math.trunc(Number(query.get('audio'))) || 0));
  const at = Math.max(0, Number(query.get('at')) || 0);
  if (ffmpegPath) {
    const info = await probe(input, 45_000);
    if (info.durationSec && info.audio.length)
      await listenAhead(
        input,
        Math.min(at, info.durationSec),
        info.durationSec,
        abort.signal,
        track,
        timingTrack(info, track)?.index ?? null,
      ).catch(() => {});
  }
  if (!res.destroyed) res.writeHead(204).end();
}

async function subtitleSync(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const body = (await readJson(req, 2_000_000)) as {
    src?: unknown;
    cues?: unknown;
    audio?: unknown;
    thorough?: unknown;
    fast?: unknown;
    quick?: unknown;
    direct?: unknown;
    at?: unknown;
    prior?: unknown;
    alternatives?: unknown;
  };
  const input = await hlsInput(typeof body.src === 'string' ? body.src : null);
  const cuesOf = (list: unknown): Cue[] =>
    (Array.isArray(list) ? list : [])
      .filter(
        (c): c is Cue =>
          Array.isArray(c) &&
          typeof c[0] === 'number' &&
          typeof c[1] === 'number' &&
          Number.isFinite(c[0]) &&
          c[1] > c[0],
      )
      .slice(0, 20_000);
  const cues = cuesOf(body.cues);
  if (cues.length < 10) throw new StreamError('bad_cues', 400, 'Not enough subtitle lines');
  // The other files in the language, for when these subtitles fit nowhere (another episode).
  const alternatives = (Array.isArray(body.alternatives) ? body.alternatives : [])
    .slice(0, 4)
    .map(cuesOf)
    .filter((c) => c.length >= 10);
  if (!ffmpegPath) throw new StreamError('no_ffmpeg', 501, 'ffmpeg is not available');
  const info = await probe(input, 45_000);
  if (!info.durationSec || !info.audio.length)
    throw new StreamError('no_audio', 422, 'The video has no audio or no known length');
  // The player drops the request when the viewer switches subtitles: stop the work too.
  const abort = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) abort.abort();
  });
  // The viewer is waiting for this one: what nobody waits for any more leaves the line to it.
  if (body.thorough === true) stopIdleSync();
  const audio = Number(body.audio);
  const track = Number.isInteger(audio) && audio > 0 && audio < info.audio.length ? audio : 0;
  if (body.quick === true) {
    // From what the converter has already written. Where little is said (an opening with
    // music) a short stretch does not settle it: look again with more as it comes, up to four
    // minutes of the film.
    const until = Date.now() + 150_000;
    let tried = 0;
    const noSessionUntil = Date.now() + 25_000;
    const at = Number(body.at);
    const where = Number.isFinite(at) && at >= 0 ? at : undefined;
    const prior =
      typeof body.prior === 'number' && Number.isFinite(body.prior) ? body.prior : undefined;
    for (;;) {
      if (abort.signal.aborted) throw new Error('aborted');
      const session = await hls.get(HlsManager.keyOf(input, track));
      // A video that is not being converted (played as it is) has nothing on disk to listen
      // to: the stretch is read from the file.
      if (!session && (body.direct === true || Date.now() > noSessionUntil)) {
        const result = await quickSyncDirect(
          input,
          where ?? 0,
          cues,
          info.durationSec,
          abort.signal,
          track,
          body.thorough === true,
          prior,
          timingTrack(info, track)?.index ?? null,
          alternatives,
        );
        return sendJson(res, 200, { result });
      }
      const run = session?.convertedRun(where);
      // A subtitle track inside the file, written by the converter for the same stretch, gives
      // the timing exactly and from less than a minute: tried first.
      // Only around where the viewer is (the answer holds from there on): a stretch converted
      // further on may already be past a cut.
      const lookFrom = run ? Math.max(run.startSec, (where ?? run.startSec) - REF_BEFORE_SEC) : 0;
      const runEnd = run ? run.startSec + run.files.length * SEG : 0;
      const ref = session && run ? refCuesOf(session.refVtt()) : [];
      // The file has its own track here: it alone decides (the audio blends the two delays
      // around a cut, and gives no line its exact time).
      // Not for ever: a track that still says nothing by then is for another version.
      const ownTrack =
        (run?.files.length ?? 0) * SEG < REF_ALONE_SEC &&
        ref.filter(([s]) => s >= lookFrom && s < runEnd).length >= 10;
      if (session && run && runEnd - lookFrom >= REF_MIN_SEC) {
        const answer = refAnswer(cues, ref, lookFrom, runEnd);
        if (answer) {
          log(
            `sync: quick, ${answer.offset.toFixed(2)} s from the file's own subtitles${answer.parts ? ` (${answer.parts.map((p) => `${p.offset.toFixed(2)} from ${p.from}`).join(', ')})` : ''}, ${answer.lines.length} lines, ${lookFrom}-${runEnd} s`,
          );
          return sendJson(res, 200, {
            result: { scale: 1, confidence: 0.9, windows: run.files.length, ...answer },
          });
        }
        // The file's own track fits another of the files offered: that one is for this video.
        for (const [i, alt] of alternatives.entries()) {
          const other = refAnswer(alt, ref, lookFrom, runEnd);
          if (!other) continue;
          log(
            `sync: quick, file ${i + 1} of the others fits the file's own subtitles: ${other.offset.toFixed(2)} s`,
          );
          return sendJson(res, 200, {
            result: {
              scale: 1,
              confidence: 0.9,
              windows: run.files.length,
              alternative: i,
              ...other,
            },
          });
        }
      }
      // From a minute on (enough to settle a clear delay), each 18 s up to a minute and a half
      // (what the early fit looks at), then each half minute.
      if (!ownTrack && run && run.files.length >= Math.max(10, tried + (tried < 16 ? 3 : 5))) {
        const result = await quickSync(
          run.files,
          run.startSec,
          cues,
          info.durationSec,
          abort.signal,
          body.thorough === true,
          prior,
          alternatives,
        );
        if (result || run.files.length >= QUICK_MAX_SEGMENTS) return sendJson(res, 200, { result });
        tried = run.files.length;
      }
      if (Date.now() > until) return sendJson(res, 200, { result: null });
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
  const result = await syncSubtitles(input, cues, info.durationSec, abort.signal, track, {
    surround: info.audio[track]!.channels >= 6,
    thorough: body.thorough === true,
    fast: body.fast === true,
  });
  sendJson(res, 200, { result });
}

async function embeddedSubtitles(
  res: ServerResponse,
  src: string | null,
  index: number,
): Promise<void> {
  const input = await hlsInput(src);
  const info = await probe(input, 45_000);
  const own = STREAM_PATH_RE.exec(new URL(input).pathname);
  // Extraction reads the whole file: a background reader, so it never blocks playback
  // of another torrent and stops when this one is closed.
  const { vtt, complete } = await subs.read(
    input,
    info.subtitles,
    index,
    () => (own ? engine.acquire(own[1]!, { background: true }) : () => {}),
    own ? { ffmpegInput: `${input}?bg=1`, torrent: own[1]! } : {},
  );
  res.writeHead(200, {
    'Content-Type': 'text/vtt; charset=utf-8',
    'Content-Length': Buffer.byteLength(vtt),
    'Cache-Control': 'no-store',
    'X-Subtitle-Complete': complete ? '1' : '0',
  });
  res.end(vtt);
}

async function subtitles(res: ServerResponse, raw: string | null): Promise<void> {
  if (!raw || !/^https?:\/\//i.test(raw))
    throw new StreamError('bad_url', 400, 'Invalid subtitle URL');
  // Follow redirects by hand so every hop is checked, not only the first address.
  let target = new URL(raw);
  let upstream: Response | null = null;
  for (let hop = 0; hop < 4; hop++) {
    await assertPublicUrl(target);
    upstream = await fetch(target, {
      signal: AbortSignal.timeout(10_000),
      redirect: 'manual',
    }).catch(() => null);
    const next =
      upstream?.status && upstream.status >= 300 && upstream.status < 400
        ? upstream.headers.get('location')
        : null;
    if (!next) break;
    try {
      target = new URL(next, target);
    } catch {
      upstream = null;
      break;
    }
    if (!/^https?:$/.test(target.protocol)) {
      upstream = null;
      break;
    }
    upstream = null;
  }
  if (!upstream?.ok)
    throw new StreamError('upstream_failed', 502, 'Could not download the subtitles');
  const buf = Buffer.from(await upstream.arrayBuffer());
  if (buf.length > 5_000_000) throw new StreamError('too_large', 413, 'Subtitle file too large');
  res.writeHead(200, {
    'Content-Type': 'text/plain; charset=binary',
    'Content-Length': buf.length,
  });
  res.end(buf);
}

function health(res: ServerResponse): void {
  sendJson(res, 200, {
    ok: true,
    name: 'couch-potatoes-streaming',
    version: VERSION,
    transcode: Boolean(ffmpegPath),
    torrents: engine.size,
    torrentsEnabled: config.torrents,
  });
}

// ─── Router ───────────────────────────────────────────────────────────────────

async function route(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const url = new URL(req.url ?? '/', 'http://x');
  const p = url.pathname;
  const method = req.method ?? 'GET';
  let m: RegExpExecArray | null;

  if (method === 'OPTIONS') return void res.writeHead(204).end();
  if ((p === '/health' || p === '/') && method === 'GET') return health(res);
  if (p === '/torrents' && method === 'POST') return openTorrent(req, res);
  if (p === '/torrents/race' && method === 'POST') return raceTorrents(req, res);
  if (p === '/probe' && method === 'GET') return probeSource(res, url.searchParams.get('src'));
  if (p === '/subtitles/listen' && method === 'POST') return subtitleListen(res, url.searchParams);
  if (p === '/subtitles/sync' && method === 'POST') return subtitleSync(req, res);
  if (p === '/playback' && method === 'POST') {
    setPlayerShort(url.searchParams.get('low') === '1');
    return void res.writeHead(204).end();
  }
  if (p === '/bars' && method === 'GET')
    return pictureBars(
      res,
      url.searchParams.get('src'),
      Math.max(0, Number(url.searchParams.get('at')) || 0),
    );
  if (p === '/hash' && method === 'GET') return fileHash(res, url.searchParams.get('src'));
  if (p === '/subtitles/embedded' && method === 'GET')
    return embeddedSubtitles(
      res,
      url.searchParams.get('src'),
      Number(url.searchParams.get('index')),
    );
  if ((m = /^\/torrents\/(\w+)\/stats$/.exec(p)) && method === 'GET') {
    const stats = engine.stats(requireHash(m[1]));
    return stats
      ? sendJson(res, 200, stats)
      : sendJson(res, 404, { error: 'not_found', message: 'Torrent not open' });
  }
  if (
    (m = /^\/torrents\/(\w+)\/files\/(\d+)\/stream$/.exec(p)) &&
    (method === 'GET' || method === 'HEAD')
  )
    return streamFile(
      req,
      res,
      requireHash(m[1]),
      Number(m[2]),
      url.searchParams.get('bg') === '1',
    );
  if ((m = /^\/torrents\/(\w+)\/files\/(\d+)\/media$/.exec(p)) && method === 'GET')
    return fileMedia(res, requireHash(m[1]), Number(m[2]));
  if (p === '/hls/master.m3u8' && method === 'GET')
    return hlsPlaylist(res, url.searchParams.get('src'), url.searchParams.get('audio'));
  if ((m = /^\/hls\/([a-f0-9]{16})\/seg-(\d+)\.ts$/.exec(p)) && method === 'GET')
    return hlsSegment(res, m[1]!, Number(m[2]));
  if (p === '/live/check' && method === 'POST') return liveCheck(req, res);
  if (p === '/live/master.m3u8' && method === 'GET')
    return livePlaylist(
      res,
      url.searchParams.get('src'),
      url.searchParams.get('ua'),
      url.searchParams.get('referer'),
    );
  if ((m = /^\/live\/([a-f0-9]{16})\/seg-(\d+)\.ts$/.exec(p)) && method === 'GET')
    return liveSegment(res, m[1]!, Number(m[2]));
  if (p === '/subtitles' && method === 'GET') return subtitles(res, url.searchParams.get('url'));
  if ((m = /^\/remote\/([a-f0-9]{32})$/.exec(p)) && (method === 'GET' || method === 'HEAD'))
    return serveRemote(req, res, m[1]!);
  if (p === '/watch' && (method === 'GET' || method === 'HEAD')) {
    const input = await hlsInput(url.searchParams.get('src'));
    const remote = await remoteFile(await directUrl(input));
    // It can't be read in parts here: the player goes to the file itself.
    if (!remote) return void res.writeHead(302, { Location: input }).end();
    return serveRemote(req, res, remote.id, true);
  }
  throw new StreamError('not_found', 404, 'Not found');
}

const QUIET = /^\/(health|playback|torrents\/\w+\/stats)$/;

const server = createServer((req, res) => {
  const started = Date.now();
  cors(req, res);
  res.once('close', () => {
    const reqPath = (req.url ?? '').split('?')[0]!;
    if (QUIET.test(reqPath)) return;
    const range = req.headers.range ? ` ${req.headers.range}` : '';
    log(`${req.method} ${reqPath}${range} → ${res.statusCode} ${Date.now() - started}ms`);
  });
  route(req, res).catch((err) => {
    if (err instanceof StreamError && err.code === 'aborted') return;
    if (!(err instanceof StreamError) || err.status >= 500) log(`error ${req.url}: ${String(err)}`);
    sendError(res, err);
  });
});

// Leftovers from a crash or kill -9. Only folders this server creates are touched.
// On Windows the app can't ask the server to stop (it is simply ended), so this happens on
// every start there. It must neither delay nor break the start: a file held by an antivirus
// can't be deleted. Folders are moved aside at once and deleted afterwards.
await mkdir(config.dataDir, { recursive: true });
for (const name of await readdir(config.dataDir)) {
  if (!/^(trash-.+|hls|live|subs|[a-f0-9]{40})$/.test(name)) continue;
  let target = path.join(config.dataDir, name);
  if (!name.startsWith('trash-')) {
    const aside = path.join(config.dataDir, `trash-${Date.now()}-${name}`);
    await rename(target, aside).then(
      () => (target = aside),
      (err) => log(`leftover ${name}: ${String(err)}`),
    );
    // Not moved: leave it, a new stream may be about to use that folder.
    if (target !== aside) continue;
  }
  rm(target, { recursive: true, force: true, maxRetries: 3 }).catch((err) =>
    log(`leftover ${name}: ${String(err)}`),
  );
}
server.listen(config.port, config.host, () => {
  void detectEncoder(ffmpegPath);
  log(`Couch Potatoes streaming server on http://${config.host}:${config.port}`);
  log(`data: ${config.dataDir} · ffmpeg: ${ffmpegPath ?? 'not found (no conversion)'}`);
});
server.on('error', (err) => {
  log(`server error: ${err.message}`);
  process.exit(1);
});

// Something left unhandled in the background (a locked file, a dropped connection) must not end
// the server: the video being watched and a sync under way would go with it.
process.on('unhandledRejection', (err) => log(`unhandled: ${String(err)}`));

let closing = false;
async function shutdown(signal: string): Promise<void> {
  if (closing) return;
  closing = true;
  log(`${signal}: stopping streams and deleting downloaded data…`);
  server.close();
  server.closeAllConnections();
  await Promise.allSettled([hls.closeAll(), live.closeAll(), subs.closeAll(), engine.close()]);
  process.exit(0);
}
process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
