/**
 * Which H.264 encoder converts video here. The computer's video chip uses a small part of
 * the processor the software encoder needs, so it is taken whenever it really works.
 */
import { execFile } from 'node:child_process';
import { config } from './config.ts';
import { log } from './log.ts';

export type Encoder = {
  name: string;
  /** Arguments before the input (hardware decoding). */
  input: string[];
  output: string[];
};

const SHAPE = ['-profile:v', 'high', '-level:v', '4.1'];
const HARDWARE: Record<string, Encoder[]> = {
  darwin: [
    {
      name: 'h264_videotoolbox',
      input: ['-hwaccel', 'videotoolbox'],
      output: ['-c:v', 'h264_videotoolbox', '-b:v', '8M', ...SHAPE],
    },
  ],
  // NVIDIA, then Intel. Anything else converts in software.
  win32: [
    {
      name: 'h264_nvenc',
      input: [],
      output: ['-c:v', 'h264_nvenc', '-forced-idr', '1', '-b:v', '8M', ...SHAPE],
    },
    {
      name: 'h264_qsv',
      input: [],
      output: ['-c:v', 'h264_qsv', '-forced_idr', '1', '-b:v', '8M', ...SHAPE],
    },
  ],
};

export const SOFTWARE: Encoder = {
  name: 'libx264',
  input: [],
  // Conversion has to stay ahead of playback on ordinary laptops.
  output: [
    ...['-c:v', 'libx264', '-preset', 'superfast', '-crf', '22'],
    ...['-maxrate', '8M', '-bufsize', '16M'],
    ...SHAPE,
  ],
};

let chosen = SOFTWARE;
export const encoder = () => chosen;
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

export async function detectEncoder(ffmpeg: string | null): Promise<void> {
  if (!ffmpeg || config.hls.videoEncoder === 'libx264') return;
  for (const e of HARDWARE[process.platform] ?? []) {
    if (await works(ffmpeg, e)) {
      chosen = e;
      break;
    }
  }
  log(`video encoder: ${chosen.name}`);
}
