/**
 * ffmpeg inside the browser (WebAssembly): reads what is in a stretch of a file, and turns it
 * into the MP4 pieces the browser plays, without any server. One instance, one job at a time.
 */
import type { FFmpeg } from '@ffmpeg/ffmpeg';
import { mark, seconds } from '../diagnostics';
import type { EmbeddedSubtitle, MediaInfo } from '@/features/addons/streamingServer';

/** Change it whenever public/ffmpeg changes: phones keep their copy by this address. */
const CORE = '1';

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
      coreURL: await at(`/ffmpeg/ffmpeg-core.js?v=${CORE}`, 'text/javascript'),
      wasmURL: await at(`/ffmpeg/ffmpeg-core.wasm?v=${CORE}`, 'application/wasm'),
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

/** No piece takes nearly this long: it is stuck. */
const JOB_MS = 40_000;
/** Its memory only grows: started afresh every so often, or a phone would run out. */
const JOBS_PER_START = 60;
let jobs = 0;

function restart(ff: FFmpeg) {
  jobs = 0;
  loading = null;
  try {
    ff.terminate();
  } catch {
    // already gone
  }
}

let queue: Promise<unknown> = Promise.resolve();
/** Runs `job` after the ones before it: ffmpeg's file system is shared by all of them. */
function exclusive<T>(job: (ff: FFmpeg) => Promise<T>): Promise<T> {
  const run = queue.then(async () => {
    const ff = await loadFFmpeg();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const stuck = new Promise<never>((_, no) => {
        timer = setTimeout(() => no(new Error('ffmpeg is stuck')), JOB_MS);
      });
      const done = await Promise.race([job(ff), stuck]);
      if (++jobs >= JOBS_PER_START) restart(ff);
      return done;
    } catch (err) {
      // Whatever state it is in, the next piece gets a new one.
      restart(ff);
      throw err;
    } finally {
      clearTimeout(timer);
    }
  });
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
};

/** A piece of the file (header + whole clusters) as fragmented MP4. */
export function remux(bytes: Uint8Array, o: RemuxOptions): Promise<Uint8Array> {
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
    await ff.deleteFile('in.mkv').catch(() => 0);
    await ff.deleteFile('out.mp4').catch(() => 0);
    return mp4;
  });
}

/**
 * What the subtitle sync needs from a piece: its voices (8 kHz mono, 16-bit) and the lines of
 * the file's own subtitle track (WebVTT, times of the film), when it has one.
 */
export function listen(
  bytes: Uint8Array,
  audio: number,
  refStream: number | null,
  /** A file of sound alone has no times of its own to keep, and one track. */
  kind = 'mkv',
): Promise<{ pcm: Uint8Array; vtt: string }> {
  return exclusive(async (ff) => {
    const file = `hear.${kind}`;
    await ff.writeFile(file, bytes);
    const voices = ['-map', `0:a:${audio}`, '-ac', '1', '-ar', '8000'];
    voices.push('-af', 'highpass=f=100,lowpass=f=3800', '-f', 's16le', 'hear.pcm');
    const lines =
      refStream === null
        ? []
        : ['-map', `0:${refStream}`, '-c:s', 'webvtt', '-f', 'webvtt', 'hear.vtt'];
    const read = async (args: string[]) => {
      await ff.exec(['-copyts', '-i', file, ...args]).catch(() => 1);
      return ((await ff.readFile('hear.pcm').catch(() => null)) as Uint8Array | null) ?? null;
    };
    let pcm = await read([...voices, ...lines]);
    // The subtitle track may be what ffmpeg refused: the audio never waits on it.
    if (!pcm?.length && lines.length) pcm = await read(voices);
    const vtt = lines.length
      ? ((await ff.readFile('hear.vtt', 'utf8').catch(() => '')) as string)
      : '';
    for (const f of [file, 'hear.pcm', 'hear.vtt']) await ff.deleteFile(f).catch(() => 0);
    return { pcm: pcm ?? new Uint8Array(0), vtt };
  });
}
