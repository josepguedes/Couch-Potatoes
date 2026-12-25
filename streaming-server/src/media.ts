/** ffmpeg: finding the binary and reading what's inside a video (container, codecs, length). */
import { spawn } from 'node:child_process';
import { accessSync, constants } from 'node:fs';
import ffmpegStatic from 'ffmpeg-static';
import { config } from './config.ts';
import { StreamError } from './errors.ts';
import { localUrl } from './remote.ts';
import { withDirectUrl } from './resolve.ts';

function findFfmpeg(): string | null {
  for (const candidate of [config.ffmpegPath, ffmpegStatic]) {
    if (!candidate) continue;
    try {
      accessSync(candidate, constants.X_OK);
      return candidate;
    } catch {
      // try the next one
    }
  }
  return null;
}

/** Null when ffmpeg isn't available: then files play only if the browser can decode them. */
export const ffmpegPath = findFfmpeg();

export type MediaInfo = {
  /** ffmpeg demuxer name, e.g. "matroska,webm" or "mov,mp4,m4a,3gp,3g2,mj2". */
  container: string;
  durationSec: number | null;
  video: {
    codec: string;
    pixFmt: string | null;
    width: number;
    height: number;
    /** Frames per second (23.976, 25…); null when ffmpeg didn't say. */
    fps: number | null;
  } | null;
  /** `lang` is the file's tag ("eng", "por"…); null when untagged. */
  audio: { codec: string; channels: number; lang: string | null }[];
  /** Text subtitle tracks inside the file (bitmap ones like PGS can't be converted). */
  subtitles: SubtitleTrack[];
};

export type SubtitleTrack = {
  /** ffmpeg stream index (`-map 0:<index>`). */
  index: number;
  lang: string;
  codec: string;
  title: string | null;
  forced: boolean;
};

/** Subtitle codecs ffmpeg can turn into WebVTT. */
const TEXT_SUBS = new Set([
  'subrip',
  'srt',
  'ass',
  'ssa',
  'webvtt',
  'mov_text',
  'text',
  'microdvd',
  'subviewer',
  'subviewer1',
  'sami',
  'realtext',
  'mpl2',
  'jacosub',
  'pjs',
  'vplayer',
  'stl',
]);

/**
 * The lines of ffmpeg's output. On Windows it ends them with \r\n, and `.` in a regex doesn't
 * match \r, so every `(.*)$` below failed there: the file looked like it had no video and no audio.
 */
const lines = (text: string): string[] => text.split(/\r?\n/);

/** Text subtitle tracks from `ffmpeg -i` output, with their language and title. */
export function parseSubtitleTracks(stderr: string): SubtitleTrack[] {
  const tracks: SubtitleTrack[] = [];
  let last: SubtitleTrack | null = null;
  for (const line of lines(stderr)) {
    const m = /Stream #0:(\d+)(?:\[\w+\])?(?:\((\w+)\))?.*?: (\w+): (\w+)(.*)$/.exec(line);
    if (m) {
      last = null;
      const [, index, lang, kind, codec, rest] = m as unknown as [
        string,
        string,
        string | undefined,
        string,
        string,
        string,
      ];
      if (kind !== 'Subtitle' || !TEXT_SUBS.has(codec)) continue;
      last = {
        index: Number(index),
        lang: lang && lang !== 'und' ? lang.toLowerCase() : 'und',
        codec,
        title: null,
        forced: /\(forced\)/.test(rest),
      };
      tracks.push(last);
      continue;
    }
    const title = last && /^\s+title\s*:\s*(.+)$/.exec(line);
    if (title && last && !last.title) last.title = title[1]!.trim().slice(0, 80);
  }
  return tracks;
}

const CHANNELS: Record<string, number> = {
  mono: 1,
  stereo: 2,
  '2.1': 3,
  quad: 4,
  '5.0': 5,
  '5.1': 6,
  '6.1': 7,
  '7.1': 8,
};

/** Parses the stream summary ffmpeg prints for `ffmpeg -i <input>`. */
export function parseFfmpegInfo(stderr: string): MediaInfo | null {
  const input = /^Input #0, (.+?), from /m.exec(stderr);
  if (!input) return null;
  const dur = /Duration: (\d+):(\d{2}):(\d{2}(?:\.\d+)?)/.exec(stderr);
  const durationSec = dur ? Number(dur[1]) * 3600 + Number(dur[2]) * 60 + Number(dur[3]) : null;

  let video: MediaInfo['video'] = null;
  const audio: MediaInfo['audio'] = [];
  for (const line of lines(stderr)) {
    const m = /Stream #0:\d+.*?: (Video|Audio): (\w+)(.*)$/.exec(line);
    if (!m) continue;
    const [, kind, codec, rest] = m as unknown as [string, string, string, string];
    if (kind === 'Video' && !video && !/attached pic/.test(rest)) {
      const size = /\b(\d{2,5})x(\d{2,5})\b/.exec(rest);
      const fps = /([\d.]+) fps/.exec(rest);
      const pix = /\b(yuv\w+|yuvj\w+|nv12|nv21|p010\w*|gray\w*|rgb\w*|bgr\w*)\b/.exec(rest);
      video = {
        codec,
        pixFmt: pix?.[1] ?? null,
        width: size ? Number(size[1]) : 0,
        height: size ? Number(size[2]) : 0,
        fps: fps ? Number(fps[1]) || null : null,
      };
    } else if (kind === 'Audio') {
      const layout = /Hz, ([\w.()]+)/.exec(rest)?.[1]?.replace(/\(.*\)$/, '') ?? '';
      const channels = CHANNELS[layout] ?? (Number(/(\d+) channels/.exec(rest)?.[1]) || 2);
      const lang = /Stream #0:\d+(?:\[0x[0-9a-f]+\])?\(([a-z]{2,3})\)/i.exec(line)?.[1] ?? null;
      audio.push({ codec, channels, lang: lang && lang !== 'und' ? lang.toLowerCase() : null });
    }
  }
  return {
    container: input[1]!,
    durationSec: durationSec && durationSec > 0 ? durationSec : null,
    video,
    audio,
    subtitles: parseSubtitleTracks(stderr),
  };
}

const probes = new Map<string, Promise<MediaInfo>>();

/** Reads the container and codecs of `input` (a URL). Cached per input. */
export function probe(input: string, timeoutMs = 25_000): Promise<MediaInfo> {
  const cached = probes.get(input);
  if (cached) return cached;
  const p = withDirectUrl(input, async (url) => runProbe(await localUrl(url), timeoutMs));
  probes.set(input, p);
  p.catch(() => probes.delete(input));
  return p;
}

export function forgetProbe(input: string): void {
  probes.delete(input);
}

function runProbe(input: string, timeoutMs: number): Promise<MediaInfo> {
  return new Promise((resolve, reject) => {
    if (!ffmpegPath) return reject(new StreamError('no_ffmpeg', 501, 'ffmpeg is not available'));
    const proc = spawn(ffmpegPath, ['-hide_banner', '-nostdin', '-i', input], {
      windowsHide: true,
      stdio: ['ignore', 'ignore', 'pipe'],
    });
    let stderr = '';
    proc.stderr.setEncoding('utf8');
    proc.stderr.on('data', (d: string) => {
      if (stderr.length < 64_000) stderr += d;
    });
    const timer = setTimeout(() => {
      proc.kill('SIGKILL');
      reject(new StreamError('probe_timeout', 504, 'Reading the video took too long'));
    }, timeoutMs);
    proc.on('error', (err) => {
      clearTimeout(timer);
      reject(new StreamError('probe_failed', 500, err.message));
    });
    proc.on('close', () => {
      clearTimeout(timer);
      const info = parseFfmpegInfo(stderr);
      if (info) resolve(info);
      else reject(new StreamError('probe_failed', 422, 'Could not read the video format'));
    });
  });
}

const MIME: Record<string, string> = {
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  mov: 'video/quicktime',
  mkv: 'video/x-matroska',
  webm: 'video/webm',
  avi: 'video/x-msvideo',
  ts: 'video/mp2t',
  m2ts: 'video/mp2t',
  wmv: 'video/x-ms-wmv',
  flv: 'video/x-flv',
  mpg: 'video/mpeg',
  mpeg: 'video/mpeg',
};

export const mimeOf = (name: string): string =>
  MIME[/\.(\w+)$/.exec(name)?.[1]?.toLowerCase() ?? ''] ?? 'application/octet-stream';

/** Tracks with only a few lines (signs, songs, foreign words), or that talk over the film. */
const PARTIAL_TRACK = /forced|signs?\b|songs?\b|commentary|coment[aá]rio|karaoke|форс|надпис/i;

/**
 * The subtitle track of the file the sync reads its timing from: a full one, best in the language
 * being spoken (its lines start and end with the voices), then English. The first one listed is
 * often a "Forced" track with next to nothing in it, not always marked as such.
 */
export function timingTrack(info: MediaInfo, audioIndex = 0): SubtitleTrack | null {
  const spoken = info.audio[audioIndex]?.lang ?? null;
  const score = (t: SubtitleTrack) =>
    (spoken && t.lang === spoken ? 2 : 0) + (t.lang && /^en/i.test(t.lang) ? 1 : 0);
  return info.subtitles
    .filter((t) => !t.forced && !PARTIAL_TRACK.test(t.title ?? ''))
    .reduce<SubtitleTrack | null>((best, t) => (!best || score(t) > score(best) ? t : best), null);
}
