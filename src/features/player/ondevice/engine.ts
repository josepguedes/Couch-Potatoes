/**
 * Plays a video file (MKV, any codecs the phone decodes) with no server: the file is read from
 * the link piece by piece, each piece is turned into MP4 by ffmpeg in the browser and appended
 * to a MediaSource, a little ahead of where the viewer is. Seeking uses the file's own index.
 */
import { mark, seconds } from '../diagnostics';
import { clusterTicks, isCluster, timeSec } from './ebml';
import { listen, remux } from './ffmpeg';
import { boxes, codecString } from './mp4';
import { forgetSession, getSession, PlainVideo, rangeBytes, type Session } from './session';

/** How far ahead of the playhead to keep reading: as much as this many bytes hold… */
const AHEAD_BYTES = 60 * 1024 * 1024;
/** …within these seconds (the subtitle sync listens to two minutes to be sure). */
const AHEAD_MIN_SEC = 45;
const AHEAD_MAX_SEC = 150;
/** Small pieces first, so the picture comes soon, then bigger ones. */
const PIECE_BYTES = [3, 5, 10].map((mb) => mb * 1024 * 1024);
const OVERSCAN = 256 * 1024;
const MORE_BYTES = 3 * 1024 * 1024;

export type DeviceHooks = {
  /** Where to start (seconds). */
  startAt: number;
  /** The audio track of the file (0 = first). */
  audio: number;
  /** A piece arrived: the video is alive. */
  onData: () => void;
  onError: (reason: 'media' | 'network') => void;
};

type MediaSourceLike = MediaSource;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const deviceSupported = () =>
  typeof WebAssembly === 'object' &&
  typeof window !== 'undefined' &&
  ('ManagedMediaSource' in window || 'MediaSource' in window);

/** Where the last cluster of the piece begins, or -1 when it holds only one. */
export function lastCluster(data: Uint8Array): number {
  for (let i = data.length - 8; i > 8; i--) if (isCluster(data, i)) return i;
  return -1;
}

const withHeader = (session: Session, piece: Uint8Array) => {
  const file = new Uint8Array(session.headBytes.length + piece.length);
  file.set(session.headBytes);
  file.set(piece, session.headBytes.length);
  return file;
};

/** Starts playing `url` in `video`; returns the function that stops it. */
export function attachDevice(video: HTMLVideoElement, url: string, hooks: DeviceHooks): () => void {
  let dead = false;
  let gen = 0;
  let ms: MediaSourceLike | null = null;
  let sb: SourceBuffer | null = null;
  let init: Uint8Array | null = null;
  let objectUrl = '';
  let pendingStart = hooks.startAt;
  const opened = Date.now();
  let firstData = false;

  const aheadOf = (t: number) => {
    for (let i = 0; i < video.buffered.length; i++)
      if (t >= video.buffered.start(i) - 0.3 && t <= video.buffered.end(i))
        return video.buffered.end(i) - t;
    return 0;
  };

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
    let heard: Promise<void> = Promise.resolve();
    const aheadSec = Math.min(
      AHEAD_MAX_SEC,
      Math.max(AHEAD_MIN_SEC, (AHEAD_BYTES / session.total) * session.duration || 0),
    );
    while (g === gen && !dead) {
      if (pos >= session.total) {
        if (ms?.readyState === 'open') {
          await whenIdle();
          try {
            ms.endOfStream();
          } catch {
            // already closed
          }
        }
        return;
      }
      if (!first && aheadOf(video.currentTime) > aheadSec) {
        await sleep(400);
        continue;
      }
      const opening = pos === session.head.firstCluster ? session.opening : null;
      if (opening) session.opening = null;
      const want = opening?.length ?? PIECE_BYTES[Math.min(count, PIECE_BYTES.length - 1)]!;
      let data =
        opening ??
        (await rangeBytes(session.url, pos, Math.min(session.total, pos + want + OVERSCAN) - 1));
      count++;
      if (g !== gen || dead) return;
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
        const more = await rangeBytes(
          session.url,
          from,
          Math.min(session.total, from + MORE_BYTES) - 1,
        );
        if (g !== gen || dead) return;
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
      const audioCodec = session.media.audio[hooks.audio]?.codec;
      const mp4 = await remux(withHeader(session, piece), {
        audio: hooks.audio,
        copyAudio: audioCodec === 'aac',
        hevc: session.hevc,
      });
      if (g !== gen || dead) return;

      const bx = boxes(mp4);
      const firstFragment = bx.find((b) => b.type === 'moof');
      const media = bx.filter((b) => b.type === 'moof' || b.type === 'mdat');
      if (!firstFragment || !media.length) throw new Error('empty piece');
      if (first) mark(`device: first piece converted after ${seconds(opened)}`);
      if (!init) {
        init = mp4.slice(0, firstFragment.start);
        sb = ms!.addSourceBuffer(`video/mp4; codecs="${codecString(init)}"`);
        sb.mode = 'segments';
        await append(init);
      } else if (first) {
        await append(init);
      }
      sb!.timestampOffset = startsAt;
      await appendOrMakeRoom(mp4.subarray(media[0]!.start, media[media.length - 1]!.end), g);
      if (g !== gen || dead) return;
      first = false;
      pos += cut;

      let end = startsAt + 20;
      for (let i = 0; i < video.buffered.length; i++)
        if (startsAt + 0.5 >= video.buffered.start(i) && startsAt + 0.5 <= video.buffered.end(i))
          end = video.buffered.end(i);
      // Two pieces at most wait to be listened to, or they would pile up in memory.
      await heard;
      heard = hear(session, piece, startsAt, end);
      if (pendingStart > 0) {
        const t = pendingStart;
        pendingStart = 0;
        video.currentTime = t;
      }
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
      forgetSession(url);
      const name = (err as Error)?.name;
      hooks.onError(
        name === 'TypeError' || /HTTP|network|fetch/i.test(String(err)) ? 'network' : 'media',
      );
    });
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
    hooks.onError('media');
  };

  void (async () => {
    try {
      mark('device: opening the file');
      const session = await getSession(url);
      if (dead) return;
      mark(`device: file ready after ${seconds(opened)} (${Math.round(session.duration)} s long)`);
      const MS =
        (window as unknown as { ManagedMediaSource?: typeof MediaSource }).ManagedMediaSource ??
        MediaSource;
      ms = new MS();
      if ('ManagedMediaSource' in window)
        (video as HTMLVideoElement & { disableRemotePlayback: boolean }).disableRemotePlayback =
          true;
      objectUrl = URL.createObjectURL(ms);
      video.src = objectUrl;
      await new Promise<void>((r, no) => {
        ms!.addEventListener('sourceopen', () => r(), { once: true });
        setTimeout(() => no(new Error('the video element did not open')), 20_000);
      });
      if (dead) return;
      ms.duration = session.duration;
      video.addEventListener('seeking', onSeeking);
      video.addEventListener('error', onVideoError);
      await run(hooks.startAt);
    } catch (err) {
      if (dead) return;
      if (err instanceof PlainVideo) {
        mark('device: MP4, played as it is');
        video.addEventListener('error', onVideoError);
        video.addEventListener('progress', hooks.onData);
        video.src = err.url;
        if (hooks.startAt > 0) video.currentTime = hooks.startAt;
        void video.play().catch(() => {});
        return;
      }
      mark(`device: could not start: ${String(err).slice(0, 140)}`);
      hooks.onError('network');
    }
  })();

  return () => {
    dead = true;
    gen++;
    video.removeEventListener('seeking', onSeeking);
    video.removeEventListener('error', onVideoError);
    video.removeEventListener('progress', hooks.onData);
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  };
}
