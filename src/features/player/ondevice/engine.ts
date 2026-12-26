/**
 * Plays a video file (MKV, any codecs the phone decodes) with no server: the file is read from
 * the link piece by piece, each piece is turned into MP4 by ffmpeg in the browser and appended
 * to a MediaSource, a little ahead of where the viewer is. Seeking uses the file's own index.
 */
import { mark, seconds } from '../diagnostics';
import { clusterTicks, isCluster, timeSec } from './ebml';
import { listen, remux } from './ffmpeg';
import { boxes, codecString } from './mp4';
import { away, HttpError, readRange } from './reader';
import { forgetSession, getSession, PlainVideo, type Session } from './session';

/** How far ahead of the playhead to keep reading: as much as this many bytes hold… */
const AHEAD_BYTES = 48 * 1024 * 1024;
/** …within these seconds (the subtitle sync listens to two minutes to be sure). */
const AHEAD_MIN_SEC = 30;
const AHEAD_MAX_SEC = 150;
/** Small pieces first, so the picture comes soon, then bigger ones. */
const PIECE_BYTES = [3, 5, 10].map((mb) => mb * 1024 * 1024);
const OVERSCAN = 256 * 1024;
const MORE_BYTES = 3 * 1024 * 1024;
/** What was watched is kept this long, for going back a little. */
const KEEP_BEHIND_SEC = 40;
/** Between two pieces: too short to notice, played over. */
const SMALL_GAP_SEC = 0.5;
/** Times the video is opened again where it was before the source is given up. */
const MAX_REOPENS = 3;

export type DeviceHooks = {
  /** Where to start (seconds). */
  startAt: number;
  /** The audio track of the file (0 = first). */
  audio: number;
  /** A piece arrived: the video is alive. */
  onData: () => void;
  /** The picture can start (or start again). */
  onReady: () => void;
  onError: (reason: 'media' | 'network') => void;
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const deviceSupported = () =>
  typeof WebAssembly === 'object' &&
  typeof window !== 'undefined' &&
  ('ManagedMediaSource' in window || 'MediaSource' in window);

/** Where the last cluster of the piece begins, or -1 when it holds only one. */
export function lastCluster(data: Uint8Array): number {
  // Not one so near the end that its time is cut off.
  for (let i = data.length - 32; i > 8; i--) if (isCluster(data, i)) return i;
  return -1;
}

export const withHeader = (session: Session, piece: Uint8Array) => {
  const file = new Uint8Array(session.headBytes.length + piece.length);
  file.set(session.headBytes);
  file.set(piece, session.headBytes.length);
  return file;
};

/** Starts playing `url` in `video`; returns the function that stops it. */
export function attachDevice(video: HTMLVideoElement, url: string, hooks: DeviceHooks): () => void {
  let dead = false;
  let gen = 0;
  let ms: MediaSource | null = null;
  let sb: SourceBuffer | null = null;
  let init: Uint8Array | null = null;
  let objectUrl = '';
  let pendingStart = hooks.startAt;
  let opened = Date.now();
  let reopens = 0;
  let played = false;
  /** Seconds it moved since it was last opened. */
  let moved = 0;
  let firstData = false;

  /** The end of what plays without stopping from `t` on, or null when `t` isn't loaded. */
  const loadedTo = (t: number): number | null => {
    let end: number | null = null;
    for (let i = 0; i < video.buffered.length; i++) {
      const from = video.buffered.start(i);
      const to = video.buffered.end(i);
      if (end === null ? t >= from - SMALL_GAP_SEC && t <= to : from <= end + SMALL_GAP_SEC)
        end = Math.max(end ?? 0, to);
    }
    return end;
  };
  const aheadOf = (t: number) => Math.max(0, (loadedTo(t) ?? t) - t);

  const whenIdle = async () => {
    while (sb?.updating) await sleep(20);
  };
  const append = async (data: Uint8Array): Promise<void> => {
    const buf = sb!;
    await new Promise<void>((res, rej) => {
      const done = () => {
        buf.removeEventListener('updateend', done);
        buf.removeEventListener('error', fail);
      };
      const ok = () => {
        done();
        res();
      };
      const fail = () => {
        done();
        rej(new Error('append failed'));
      };
      buf.addEventListener('updateend', ok);
      buf.addEventListener('error', fail);
      try {
        buf.appendBuffer(data as BufferSource);
      } catch (e) {
        done();
        rej(e);
      }
    });
  };
  const removeRange = async (from: number, to: number) => {
    if (!sb || to <= from) return;
    await whenIdle();
    await new Promise<void>((res) => {
      const ok = () => {
        sb!.removeEventListener('updateend', ok);
        res();
      };
      sb!.addEventListener('updateend', ok);
      try {
        sb!.remove(from, to);
      } catch {
        sb!.removeEventListener('updateend', ok);
        res();
      }
    });
  };
  /** The browser is full: drop what was watched, and wait for more of it to be watched. */
  const appendOrMakeRoom = async (data: Uint8Array, g: number) => {
    while (g === gen && !dead) {
      try {
        await append(data);
        return;
      } catch (e) {
        if ((e as Error).name !== 'QuotaExceededError') throw e;
        await removeRange(0, Math.max(0, video.currentTime - 10));
        try {
          await append(data);
          return;
        } catch (again) {
          if ((again as Error).name !== 'QuotaExceededError') throw again;
          await sleep(2000);
        }
      }
    }
  };

  /** One at a time, behind the playing: the sync listens to what has just been read. */
  let listening: Promise<void> = Promise.resolve();
  const hear = (session: Session, piece: Uint8Array, from: number, end: number) => {
    listening = listening.then(async () => {
      if (dead) return;
      try {
        const { pcm, vtt } = await listen(
          withHeader(session, piece),
          hooks.audio,
          session.refStream,
        );
        session.addRef(vtt);
        session.addAudio(from, pcm);
        session.addCoverage(from, end);
      } catch (err) {
        // The sync goes by the other pieces.
        mark(`device: a piece could not be listened to: ${String(err).slice(0, 140)}`);
      }
    });
    return listening;
  };

  async function pump(g: number, session: Session, startPos: number) {
    let pos = startPos;
    let first = true;
    let count = 0;
    let ended = false;
    let heard: Promise<void> = Promise.resolve();
    /** The furthest read: where to go on after filling a hole. */
    let far = { pos: startPos, time: -1 };
    /** Holes already read again once: the file has nothing for them. */
    const empty = new Set<number>();
    const alive = () => g === gen && !dead;
    const read = (from: number, to: number) =>
      readRange(session, from, Math.min(session.total, to) - 1, { alive, onData: hooks.onData });
    let aheadSec = Math.min(
      AHEAD_MAX_SEC,
      Math.max(AHEAD_MIN_SEC, (AHEAD_BYTES / session.total) * session.duration || 0),
    );
    while (alive()) {
      if (!first) {
        // An iPhone throws away video it had loaded when it needs the memory: read it again,
        // or the film would stop there for good.
        const now = video.currentTime;
        const end = loadedTo(now) ?? now;
        const hole = Math.round(end);
        if (end < far.time - 1 && end - now < aheadSec && !empty.has(hole)) {
          empty.add(hole);
          setTimeout(() => empty.delete(hole), 30_000);
          aheadSec = Math.max(AHEAD_MIN_SEC, aheadSec * 0.7);
          mark(`device: the phone dropped the video at ${hole} s, reading it again`);
          pos = session.clusterFor(end).pos;
        } else if (pos >= session.total) {
          if (!ended && ms?.readyState === 'open') {
            ended = true;
            await whenIdle();
            try {
              ms.endOfStream();
            } catch {
              // already closed
            }
          }
          await sleep(500);
          continue;
        } else if (end - now > aheadSec) {
          await sleep(400);
          continue;
        }
      }
      if (pos >= session.total) return;
      const opening = pos === session.head.firstCluster ? session.opening : null;
      if (opening) session.opening = null;
      const want = opening?.length ?? PIECE_BYTES[Math.min(count, PIECE_BYTES.length - 1)]!;
      let data = opening ?? (await read(pos, pos + want + OVERSCAN));
      count++;
      if (!alive()) return;
      if (!firstData) {
        firstData = true;
        mark(`device: first piece downloaded after ${seconds(opened)}`);
      }
      hooks.onData();
      // Cut where the last cluster begins, so each piece holds whole ones. A cluster of a heavy
      // film can be larger than the piece: read on until its end shows, or seconds would be lost.
      let cut = lastCluster(data);
      while (cut < 0 && pos + data.length < session.total) {
        const from = pos + data.length;
        const more = await read(from, from + MORE_BYTES);
        if (!alive()) return;
        const longer = new Uint8Array(data.length + more.length);
        longer.set(data);
        longer.set(more, data.length);
        data = longer;
        cut = lastCluster(data);
      }
      if (cut < 0 || pos + data.length >= session.total) cut = data.length;
      const piece = data.subarray(0, cut);
      if (piece.length < 16 || !isCluster(piece, 0)) {
        pos += cut || data.length;
        continue;
      }
      const startsAt = timeSec(session.head, clusterTicks(piece, 0));
      session.addPlace(startsAt, pos);
      const audioCodec = session.media.audio[hooks.audio]?.codec;
      const convert = () =>
        remux(withHeader(session, piece), {
          audio: hooks.audio,
          copyAudio: audioCodec === 'aac',
          hevc: session.hevc,
        });
      const mp4 = await convert().catch((err: unknown) => {
        mark(`device: converting again: ${String(err).slice(0, 100)}`);
        return convert();
      });
      if (!alive()) return;

      const bx = boxes(mp4);
      const firstFragment = bx.find((b) => b.type === 'moof');
      const media = bx.filter((b) => b.type === 'moof' || b.type === 'mdat');
      if (!firstFragment || !media.length) {
        // The last bytes of a file may hold no picture; anywhere else it is an error.
        if (first || pos + cut < session.total) throw new Error('empty piece');
        pos = session.total;
        continue;
      }
      if (first) mark(`device: first piece converted after ${seconds(opened)}`);
      await whenIdle();
      if (!alive()) return;
      if (!sb) {
        init = mp4.slice(0, firstFragment.start);
        sb = ms!.addSourceBuffer(`video/mp4; codecs="${codecString(init)}"`);
        sb.mode = 'segments';
        await append(init);
      } else if (first) {
        await append(init!);
      }
      sb.timestampOffset = startsAt;
      await appendOrMakeRoom(mp4.subarray(media[0]!.start, media[media.length - 1]!.end), g);
      if (!alive()) return;
      const wasFirst = first;
      first = false;
      ended = false;
      pos += cut;

      const end = loadedTo(startsAt + 0.5) ?? startsAt;
      if (pos > far.pos) far = { pos, time: end };
      // A hole was filled up to what was already there: go on from the furthest read.
      else if (end >= far.time - 1) pos = far.pos;
      if (video.currentTime > KEEP_BEHIND_SEC + 20)
        await removeRange(0, video.currentTime - KEEP_BEHIND_SEC);

      // The picture comes first: with little ahead, a piece isn't listened to.
      if (count <= 3 || aheadOf(video.currentTime) > 10) {
        // Two pieces at most wait to be listened to, or they would pile up in memory.
        await heard;
        heard = hear(session, piece, startsAt, Math.max(end, startsAt));
      }
      if (pendingStart > 0) {
        const t = pendingStart;
        pendingStart = 0;
        video.currentTime = t;
      }
      if (wasFirst && alive()) hooks.onReady();
    }
  }

  async function run(t: number) {
    const g = ++gen;
    const session = await getSession(url);
    if (g !== gen || dead) return;
    const at = session.clusterFor(t);
    if (sb) {
      await whenIdle();
      try {
        sb.abort();
      } catch {
        // not appending
      }
      await removeRange(0, Number.isFinite(ms!.duration) ? ms!.duration : 1e9);
    }
    pump(g, session, at.pos).catch((err: unknown) => {
      if (g !== gen || dead) return;
      mark(`device: failed while reading: ${String(err).slice(0, 140)}`);
      const reason =
        err instanceof HttpError ||
        /HTTP|network|fetch|load failed|silent|cut short/i.test(String(err))
          ? 'network'
          : 'media';
      recover(reason);
    });
  }

  /** Opens the video again where it was; only when that doesn't help is the source given up. */
  function recover(reason: 'media' | 'network') {
    if (dead) return;
    forgetSession(url);
    // Never played: another source is the quicker way out.
    if (!played || reopens >= MAX_REOPENS) return hooks.onError(reason);
    reopens++;
    pendingStart = video.currentTime || pendingStart;
    mark(`device: opening the video again at ${Math.round(pendingStart)} s`);
    const mine = ++gen;
    void (async () => {
      do await sleep(500 * reopens);
      while (away());
      if (mine === gen && !dead) await open();
    })();
  }

  const onSeeking = () => {
    if (!sb || dead) return;
    if (aheadOf(video.currentTime) > 0) return;
    void run(video.currentTime);
  };
  const onVideoError = () => {
    if (dead) return;
    mark(
      `device: the video element reported error ${video.error?.code ?? '?'} ${video.error?.message ?? ''}`,
    );
    gen++;
    if (plain) hooks.onError('media');
    else recover('media');
  };
  let plain = false;

  /** A film that stands still with video loaded: step over the gap, or give it a push. */
  let last = -1;
  let still = 0;
  const watch = setInterval(() => {
    const t = video.currentTime;
    if (video.paused || video.ended || video.seeking || t !== last || plain) {
      if (!video.paused && t !== last && last >= 0) {
        played = true;
        if (++moved > 60) reopens = 0;
      }
      last = t;
      still = 0;
      return;
    }
    still++;
    if (still < 2) return;
    for (let i = 0; i < video.buffered.length; i++) {
      const from = video.buffered.start(i);
      const gap = from - t;
      // A wide gap is first read again by the pump.
      if (gap > 0 && (gap < 1.5 || (gap < 15 && still >= 20))) {
        mark(`device: stepped over a gap of ${gap.toFixed(2)} s`);
        video.currentTime = from + 0.05;
        still = 0;
        return;
      }
    }
    if (still % 5 === 0 && aheadOf(t) > 2) {
      mark('device: the video stood still with more loaded, pushed on');
      video.currentTime = t + 0.1;
    }
  }, 1000);

  async function open() {
    const mine = ++gen;
    const gone = () => dead || mine !== gen;
    opened = Date.now();
    moved = 0;
    sb = null;
    init = null;
    try {
      mark('device: opening the file');
      const session = await getSession(url);
      if (gone()) return;
      mark(`device: file ready after ${seconds(opened)} (${Math.round(session.duration)} s long)`);
      const MS =
        (window as unknown as { ManagedMediaSource?: typeof MediaSource }).ManagedMediaSource ??
        MediaSource;
      const source = new MS();
      ms = source;
      if ('ManagedMediaSource' in window)
        (video as HTMLVideoElement & { disableRemotePlayback: boolean }).disableRemotePlayback =
          true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      objectUrl = URL.createObjectURL(source);
      video.src = objectUrl;
      await new Promise<void>((r, no) => {
        source.addEventListener('sourceopen', () => r(), { once: true });
        setTimeout(() => no(new Error('the video element did not open')), 20_000);
      });
      if (gone()) return;
      source.duration = session.duration;
      await run(pendingStart);
    } catch (err) {
      if (gone()) return;
      if (err instanceof PlainVideo) {
        mark('device: MP4, played as it is');
        plain = true;
        video.addEventListener('progress', hooks.onData);
        video.src = err.url;
        if (pendingStart > 0) video.currentTime = pendingStart;
        void video.play().catch(() => {});
        return;
      }
      mark(`device: could not start: ${String(err).slice(0, 140)}`);
      recover('network');
    }
  }
  video.addEventListener('seeking', onSeeking);
  video.addEventListener('error', onVideoError);
  void open();

  return () => {
    dead = true;
    clearInterval(watch);
    gen++;
    video.removeEventListener('seeking', onSeeking);
    video.removeEventListener('error', onVideoError);
    video.removeEventListener('progress', hooks.onData);
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  };
}
