/**
 * Which H.264 encoder converts video here. The computer's video chip uses a small part of
 * the processor the software encoder needs, so it is taken whenever it really works.
 */
import { execFile } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { config } from './config.ts';
import { log } from './log.ts';

export type Encoder = {
  name: string;
  /** Arguments before the input (hardware decoding). */
  input: string[];
  output: string[];
};

const SHAPE = ['-profile:v', 'high', '-level:v', '4.1'];
// Windows: the video chip also decodes (HEVC and 4K are the heavy part). `auto` falls back to
// the processor by itself for what the chip can't read.
const WINDOWS_DECODE = ['-hwaccel', 'auto'];
const HARDWARE: Record<string, Encoder[]> = {
  darwin: [
    {
      name: 'h264_videotoolbox',
      input: ['-hwaccel', 'videotoolbox'],
      output: ['-c:v', 'h264_videotoolbox', '-b:v', '8M', ...SHAPE],
    },
  ],
  // NVIDIA, Intel, then AMD. Anything else converts in software.
  win32: [
    {
      name: 'h264_nvenc',
      input: WINDOWS_DECODE,
      output: ['-c:v', 'h264_nvenc', '-forced-idr', '1', '-b:v', '8M', ...SHAPE],
    },
    {
      name: 'h264_qsv',
      input: WINDOWS_DECODE,
      output: ['-c:v', 'h264_qsv', '-forced_idr', '1', '-b:v', '8M', ...SHAPE],
    },
    {
      name: 'h264_amf',
      input: WINDOWS_DECODE,
      output: [
        ...['-c:v', 'h264_amf', '-quality', 'speed', '-forced_idr', '1'],
        ...['-b:v', '8M', ...SHAPE],
      ],
    },
  ],
};

export const SOFTWARE: Encoder = {
  name: 'libx264',
  input: [],
  // Conversion has to stay ahead of playback on ordinary laptops.
  output: [
    ...['-c:v', 'libx264', '-preset', availableParallelism() <= 4 ? 'ultrafast' : 'superfast'],
    ...['-crf', '22'],
    ...['-maxrate', '8M', '-bufsize', '16M'],
    ...SHAPE,
  ],
};

let chosen = SOFTWARE;
export const encoder = () => chosen;

/** Tallest picture to convert to: without a video chip only a strong processor manages 1080p. */
export const maxHeight = () =>
  config.hls.maxHeight ??
  (slow || availableParallelism() <= (chosen.name === SOFTWARE.name ? 8 : 4) ? 720 : 1080);

/** Measured: this processor converts 1080p too slowly to stay ahead of playback. */
let slow = false;
/** Gives up on the video chip for the rest of this run. */
export const useSoftware = () => void (chosen = SOFTWARE);

/** Converts a few test frames: a driver can be listed by ffmpeg and still not work. */
const works = (ffmpeg: string, e: Encoder) =>
  new Promise<boolean>((resolve) => {
    const source = ['-f', 'lavfi', '-i', 'testsrc=size=1280x720:rate=24', '-frames:v', '5'];
    execFile(
      ffmpeg,
      ['-loglevel', 'error', ...source, '-pix_fmt', 'yuv420p', ...e.output, '-f', 'null', '-'],
      { timeout: 10_000, windowsHide: true },
      (err) => resolve(!err),
    );
  });

/** Converts two seconds of 1080p and times it: cores alone don't say how fast they are. */
const tooSlow = (ffmpeg: string) =>
  new Promise<boolean>((resolve) => {
    const started = Date.now();
    const source = ['-f', 'lavfi', '-i', 'testsrc=size=1920x1080:rate=24', '-frames:v', '48'];
    execFile(
      ffmpeg,
      [
        '-loglevel',
        'error',
        ...source,
        '-pix_fmt',
        'yuv420p',
        ...SOFTWARE.output,
        '-f',
        'null',
        '-',
      ],
      { timeout: 15_000, windowsHide: true },
      // Under 3x here is under playback speed with a real film to decode as well.
      () => resolve(Date.now() - started > 700),
    );
  });

let detection: Promise<void> = Promise.resolve();
/** Settled once the video chip has been looked for: a film asked for at once waits for it. */
export const encoderReady = () => detection;

export function detectEncoder(ffmpeg: string | null): Promise<void> {
  detection = detect(ffmpeg).catch((err) => log(`video encoder check failed: ${String(err)}`));
  return detection;
}

async function detect(ffmpeg: string | null): Promise<void> {
  if (!ffmpeg || config.hls.videoEncoder === 'libx264') return;
  for (const e of HARDWARE[process.platform] ?? []) {
    if (await works(ffmpeg, e)) {
      chosen = e;
      break;
    }
  }
  // No encoder on the chip: it can still do the decoding. Not the same object as SOFTWARE, so
  // a file that fails this way is tried again fully in software.
  if (chosen === SOFTWARE && process.platform === 'win32')
    chosen = { ...SOFTWARE, input: WINDOWS_DECODE };
  if (chosen.name === SOFTWARE.name) slow = await tooSlow(ffmpeg);
  log(`video encoder: ${chosen.name}, up to ${maxHeight()}p`);
}
