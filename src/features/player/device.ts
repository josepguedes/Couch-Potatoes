import { getMeasuredBandwidth } from './cache';

type NetworkInformation = { downlink?: number; saveData?: boolean };

/**
 * Best guess of the connection speed in Mbit/s: what we learnt from playback,
 * else the browser's estimate (Chrome caps it at 10), else a sensible default.
 */
export function estimateBandwidth(): number {
  const measured = getMeasuredBandwidth();
  if (measured) return measured;
  const conn = (navigator as Navigator & { connection?: NetworkInformation }).connection;
  if (conn?.saveData) return 3;
  if (conn?.downlink) return conn.downlink >= 10 ? 25 : conn.downlink;
  return 20;
}

let probe: HTMLVideoElement | null = null;
const can = (type: string) => {
  probe ??= document.createElement('video');
  return probe.canPlayType(type) !== '';
};

/** What this browser can decode natively. */
export function mediaSupport() {
  return {
    canPlayHevc:
      can('video/mp4; codecs="hvc1.1.6.L93.B0"') || can('video/mp4; codecs="hev1.1.6.L93.B0"'),
    canPlaySurround: can('audio/mp4; codecs="ac-3"') || can('audio/mp4; codecs="ec-3"'),
    // Chromium and Firefox play MKV (H.264/AAC) files; Safari doesn't.
    canPlayMatroska: !/^((?!chrome|chromium|crios|edg|android|fxios|firefox).)*safari/i.test(
      navigator.userAgent,
    ),
  };
}

/** 4 cores or 4 GB or less: the player then keeps less in memory and does less at once. */
export const isModestComputer = (
  nav: { hardwareConcurrency?: number; deviceMemory?: number } = navigator,
) => (nav.hardwareConcurrency ?? 8) <= 4 || (nav.deviceMemory ?? 8) <= 4;
