/**
 * Plays a video file (MKV, any codecs the phone decodes) with no server: the file is read from
 * the link piece by piece, each piece is turned into MP4 by ffmpeg in the browser and appended
 * to a MediaSource, a little ahead of where the viewer is. Seeking uses the file's own index.
 */
import { mark, seconds } from '../diagnostics';
import { clusterTicks, isCluster, timeSec } from './ebml';
import { remux } from './ffmpeg';
import { boxes, codecString } from './mp4';
import { forgetSession, getSession, PlainVideo, rangeBytes, type Session } from './session';

/** How far ahead of the playhead to keep reading, in seconds. */
const AHEAD_SEC = 45;
const FIRST_BYTES = 3 * 1024 * 1024;
const PIECE_BYTES = 10 * 1024 * 1024;
const OVERSCAN = 256 * 1024;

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
  const appendOrMakeRoom = async (data: Uint8Array) => {
    try {
      await append(data);
    } catch (e) {
      if ((e as Error).name !== 'QuotaExceededError') throw e;
      await removeRange(0, Math.max(0, video.currentTime - 20));
      await append(data);
    }
  };

  async function pump(g: number, session: Session, startPos: number, startTime: number) {
    let pos = startPos;
    let first = true;
    let runFrom = startTime;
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
      if (!first && aheadOf(video.currentTime) > AHEAD_SEC) {
        await sleep(400);
        continue;
      }
      const want = first ? FIRST_BYTES : PIECE_BYTES;
      const last = Math.min(session.total - 1, pos + want + OVERSCAN);
      const data = await rangeBytes(session.url, pos, last);
      if (g !== gen || dead) return;
      if (!firstData) {
        firstData = true;
        mark(`device: first piece downloaded after ${seconds(opened)}`);
      }
      hooks.onData();
      // Cut at the last whole cluster, so each piece starts where a piece of video starts.
      let cut = data.length;
      if (last < session.total - 1) {
        cut = -1;
        for (let i = data.length - 8; i > want / 2; i--)
          if (isCluster(data, i)) {
            cut = i;
            break;
          }
        if (cut < 0) cut = data.length;
      }
      const piece = data.subarray(0, cut);
      if (piece.length < 16 || !isCluster(piece, 0)) {
        pos += cut || data.length;
        continue;
      }
      const startsAt = timeSec(session.head, clusterTicks(piece, 0));
      if (first) runFrom = startsAt;
      const merged = new Uint8Array(session.headBytes.length + piece.length);
      merged.set(session.headBytes);
      merged.set(piece, session.headBytes.length);
      const audioCodec = session.media.audio[hooks.audio]?.codec;
      const { mp4, vtt } = await remux(merged, {
        audio: hooks.audio,
        copyAudio: audioCodec === 'aac',
        hevc: session.hevc,
        refStream: session.refStream,
      });
      if (g !== gen || dead) return;
      session.addRef(vtt);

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
      await appendOrMakeRoom(mp4.subarray(media[0]!.start, media[media.length - 1]!.end));
      if (g !== gen || dead) return;
      first = false;
      pos += cut;

      let end = startsAt + 20;
      for (let i = 0; i < video.buffered.length; i++)
        if (startsAt + 0.5 >= video.buffered.start(i) && startsAt + 0.5 <= video.buffered.end(i))
          end = video.buffered.end(i);
      session.addCoverage(runFrom, end);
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
    pump(g, session, at.pos, at.time).catch((err: unknown) => {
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
