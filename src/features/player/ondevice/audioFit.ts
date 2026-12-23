/**
 * Fits subtitle lines to the speech in a stretch of the film's audio, with the same measuring
 * as the streaming server (see speechfit.ts). It takes a second or more: run it in the worker.
 */
import {
  alternativeFit,
  CONFIRM_MIN_SEC,
  earlyFit,
  QUICK_SEARCH_SEC,
  quickAlign,
  SEARCH_SEC,
  type SyncResult,
} from './speechfit';
import type { Cue } from '../../../../streaming-server/src/refsync';

/** 8 kHz, 16-bit, mono. */
export const PCM_BYTES_PER_SEC = 16_000;
/** The full fit needs this much; less can only confirm a delay or find a very clear one. */
export const FULL_FIT_SEC = 120;
const EARLY_SEC = 95;

export type FitRequest = {
  pcm: Uint8Array;
  /** Film time the audio starts at. */
  start: number;
  duration: number;
  cues: Cue[];
  /** Other files in the language, tried when the lines fit nowhere. */
  alternatives: Cue[][];
  /** The delay known to hold just before. */
  prior?: number;
  /** Asked for by the viewer: look minutes away too. */
  wide: boolean;
};

export function fitAudio(r: FitRequest): SyncResult | null {
  const { pcm, start, cues, duration, prior } = r;
  const seconds = pcm.length / PCM_BYTES_PER_SEC;
  if (seconds < CONFIRM_MIN_SEC || cues.length < 10) return null;
  const full = seconds >= FULL_FIT_SEC;
  const head = pcm.subarray(0, Math.min(pcm.length, EARLY_SEC * PCM_BYTES_PER_SEC));
  return (
    (full ? quickAlign(pcm, start, cues, duration, QUICK_SEARCH_SEC, prior) : null) ??
    earlyFit(head, start, cues, prior) ??
    (full && r.wide ? quickAlign(pcm, start, cues, duration, SEARCH_SEC, prior) : null) ??
    (full ? alternativeFit(pcm, start, r.alternatives, duration) : null)
  );
}
