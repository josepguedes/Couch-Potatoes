/**
 * ffmpeg inside the browser (WebAssembly): reads what is in a stretch of a file, and turns it
 * into the MP4 pieces the browser plays, without any server. One instance, one job at a time.
 */
import type { FFmpeg } from '@ffmpeg/ffmpeg';
import { mark, seconds } from '../diagnostics';
import type { EmbeddedSubtitle, MediaInfo } from '@/features/addons/streamingServer';

let loading: Promise<FFmpeg> | null = null;
let captured = '';

export function loadFFmpeg(): Promise<FFmpeg> {
  loading ??= (async () => {
    const t0 = Date.now();
    mark('device: loading ffmpeg');
    const { FFmpeg } = await import('@ffmpeg/ffmpeg');
    const ff = new FFmpeg();
    ff.on('log', (e) => (captured += `${e.message}\n`));
    // The dev server refuses to import a file from public/ by its address, so there it goes
    // through blob: URLs; in production (whose security policy has no blob: scripts) it does not.
    const at = async (file: string, type: string) =>
      import.meta.env.DEV
        ? URL.createObjectURL(new Blob([await (await fetch(file)).arrayBuffer()], { type }))
        : file;
    const loaded = ff.load({
      coreURL: await at('/ffmpeg/ffmpeg-core.js', 'text/javascript'),
      wasmURL: await at('/ffmpeg/ffmpeg-core.wasm', 'application/wasm'),
    });
    await Promise.race([
      loaded,
      new Promise((_, no) => setTimeout(() => no(new Error('took too long')), 90_000)),
    ]);
    mark(`device: ffmpeg ready after ${seconds(t0)}`);
    return ff;
  })().catch((err: unknown) => {
    mark(`device: ffmpeg failed to load: ${String(err).slice(0, 140)}`);
    loading = null;
    throw err;
  });
  return loading;
}

let queue: Promise<unknown> = Promise.resolve();
/** Runs `job` after the ones before it: ffmpeg's file system is shared by all of them. */
function exclusive<T>(job: (ff: FFmpeg) => Promise<T>): Promise<T> {
  const run = queue.then(async () => job(await loadFFmpeg()));
  queue = run.catch(() => undefined);
  return run;
}

const CHANNELS: Record<string, number> = {
  mono: 1,
  stereo: 2,
  '2.1': 3,
  quad: 4,
  '4.0': 4,
  '5.0': 5,
  '5.1': 6,
  '6.1': 7,
  '7.1': 8,
};

/** What `ffmpeg -i` says about the file, in the shape the player already understands. */
export function parseProbe(log: string, durationSec: number | null): MediaInfo {
  const info: MediaInfo = { container: 'matroska,webm', durationSec, video: null, audio: [] };
  const subtitles: EmbeddedSubtitle[] = [];
  const lines = log.split('\n');
  for (const line of lines) {
    const m = /Stream #0:(\d+)(?:\((\w+)\))?[^\n]*?: (Video|Audio|Subtitle): (\w+)(.*)/.exec(line);
    if (!m) continue;
    const [, index, lang, kind, codec, rest = ''] = m;
    if (kind === 'Video' && !info.video) {
      const size = /(\d{2,5})x(\d{2,5})/.exec(rest);
      const pix = /^[^,]*(?:\([^)]*\))*[^,]*, (\w+)/.exec(rest);
      const fps = /([\d.]+) fps/.exec(rest);
      info.video = {
        codec: codec!,
        pixFmt: pix?.[1] ?? null,
        width: Number(size?.[1] ?? 0),
        height: Number(size?.[2] ?? 0),
        fps: fps ? Number(fps[1]) : null,
      };
    } else if (kind === 'Audio') {
      const layout =
        /Hz, ([^,]+)/
          .exec(rest)?.[1]
          ?.replace(/\(.*\)/, '')
          .trim() ?? '';
      const count = /(\d+) channels/.exec(layout)?.[1];
      info.audio.push({
        codec: codec!,
        channels: CHANNELS[layout] ?? (count ? Number(count) : 2),
        lang: lang ?? null,
      });
    } else if (kind === 'Subtitle') {
      subtitles.push({
        index: Number(index),
        lang: lang ?? 'und',
        codec: codec!,
        title: null,
        forced: /forced/.test(rest),
      });
    }
  }
  info.subtitles = subtitles;
  return info;
}

/** Streams of `bytes` (the start of a file, header included), as ffmpeg reports them. */
export function probeBytes(bytes: Uint8Array): Promise<string> {
  return exclusive(async (ff) => {
    captured = '';
    // writeFile hands the buffer over to the worker (it is emptied here): give it a copy.
    await ff.writeFile('probe.mkv', bytes.slice());
    await ff.exec(['-i', 'probe.mkv']).catch(() => 0);
    await ff.deleteFile('probe.mkv').catch(() => 0);
    return captured;
  });
}

export type RemuxOptions = {
  /** Which audio track (0 = the first one of the file). */
  audio: number;
  /** Keep the audio as it is (AAC); otherwise it is converted to stereo AAC. */
  copyAudio: boolean;
  /** HEVC needs the `hvc1` tag for Safari to show it. */
  hevc: boolean;
  /** Stream number of the file's own subtitle track, to read its lines (with film times). */
  refStream: number | null;
};

/**
 * A piece of the file (header + whole clusters) as fragmented MP4, plus the lines of the
 * file's own subtitle track in that piece (WebVTT, times of the film).
 */
export function remux(
  bytes: Uint8Array,
  o: RemuxOptions,
): Promise<{ mp4: Uint8Array; vtt: string }> {
  return exclusive(async (ff) => {
    await ff.writeFile('in.mkv', bytes); // handed over: the caller must not reuse `bytes`
    const audio = o.copyAudio ? ['-c:a', 'copy'] : ['-c:a', 'aac', '-b:a', '192k', '-ac', '2'];
    await ff.exec([
      '-i',
      'in.mkv',
      '-map',
      '0:v:0',
      '-map',
      `0:a:${o.audio}`,
      '-c:v',
      'copy',
      ...(o.hevc ? ['-tag:v', 'hvc1'] : []),
      ...audio,
      '-movflags',
      'frag_keyframe+empty_moov+default_base_moof',
      '-f',
      'mp4',
      'out.mp4',
    ]);
    const mp4 = (await ff.readFile('out.mp4')) as Uint8Array;
    let vtt = '';
    if (o.refStream !== null) {
      try {
        const code = await ff.exec([
          '-copyts',
          '-i',
          'in.mkv',
          '-map',
          `0:${o.refStream}`,
          '-c:s',
          'webvtt',
          '-f',
          'webvtt',
          'ref.vtt',
        ]);
        if (code === 0) vtt = (await ff.readFile('ref.vtt', 'utf8')) as string;
      } catch {
        // the track could not be read in this piece: the sync waits for another one
      }
      await ff.deleteFile('ref.vtt').catch(() => 0);
    }
    await ff.deleteFile('in.mkv').catch(() => 0);
    await ff.deleteFile('out.mp4').catch(() => 0);
    return { mp4, vtt };
  });
}
