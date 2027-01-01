/**
 * Which of a match's sources to open: each is tried as soon as it is listed, down to the first
 * bytes of video, and the player is handed the first that answers without waiting for the rest.
 */

/** How many are tried; the rest keep their place behind those that answered. */
const TRIED = 20;
/** How long, from the first one listed, the others are still waited on, in ms. */
const DEADLINE = 3_500;
/** Once the first answered, how long a better picture has to answer too, in ms. */
const GRACE = 600;

/** What each link that answered turned out to show (kept to compare against what is playing). */
export const pictures = new Map<string, Picture>();

/** Links that did not answer a probe: the player gives them little time before the next. */
export const unreachable = new Set<string>();

const SLATED_KEY = 'cp.slated';
/** How long a source that showed a notice is left out, in ms: the notice may go away. */
const SLATED_MS = 6 * 3_600_000;

type Named = { name?: string | null; title?: string | null };
/** A source by its name and not by its link: the link changes at every request. */
const slateKey = (s: Named) => `${s.name ?? ''}|${s.title ?? ''}`;

function readSlated(): Record<string, number> {
  try {
    const all = JSON.parse(localStorage.getItem(SLATED_KEY) ?? '{}') as Record<string, number>;
    return Object.fromEntries(Object.entries(all).filter(([, until]) => until > Date.now()));
  } catch {
    return {};
  }
}

/** Remembers that this source showed a notice in place of the channel (kept in this browser). */
export function markSlated(s: Named): void {
  try {
    localStorage.setItem(
      SLATED_KEY,
      JSON.stringify({ ...readSlated(), [slateKey(s)]: Date.now() + SLATED_MS }),
    );
  } catch {
    // Storage full or not allowed: it is only forgotten.
  }
}

export const isSlated = (s: Named): boolean => slateKey(s) in readSlated();

/** What a source's picture turned out to be: height in pixels and frames per second (0 = unknown). */
export type Picture = { height: number; fps: number };

/** A higher number is a better picture: size first, then smoothness. */
export const pictureScore = (p?: Picture | void): number =>
  p ? p.height * 1000 + Math.min(p.fps, 60) : 0;

/**
 * A source of the same channel that is clearly better than the one playing, or -1: a taller
 * picture, or as tall and much smoother. Only what was already measured is looked at, so
 * asking costs nothing; a small gain is not worth the gap of changing.
 */
export function betterThan<T extends { href: string; title: string | null; name: string | null }>(
  sources: T[],
  at: number,
  channelOf: (s: T) => string,
): number {
  const now = sources[at];
  const cur = now && pictures.get(now.href);
  if (!now || !cur) return -1;
  let best = -1;
  let bestScore = pictureScore(cur);
  sources.forEach((s, i) => {
    const p = pictures.get(s.href);
    if (i === at || !p || unreachable.has(s.href) || channelOf(s) !== channelOf(now)) return;
    const clearly =
      p.height >= cur.height * 1.25 || (p.height >= cur.height && p.fps >= cur.fps + 20);
    if (clearly && pictureScore(p) > bestScore) {
      best = i;
      bestScore = pictureScore(p);
    }
  });
  return best;
}

/** Bits read from an H.264 parameter set, with the emulation bytes already taken out. */
function bitReader(b: Uint8Array) {
  let pos = 0;
  const bit = () => {
    const v = (b[pos >> 3]! >> (7 - (pos & 7))) & 1;
    pos++;
    return v;
  };
  const bits = (n: number) => {
    let v = 0;
    for (let i = 0; i < n; i++) v = v * 2 + bit();
    return v;
  };
  const ue = () => {
    let zeros = 0;
    while (!bit() && zeros < 32) zeros++;
    return 2 ** zeros - 1 + bits(zeros);
  };
  const se = () => {
    const k = ue();
    return k % 2 ? (k + 1) / 2 : -k / 2;
  };
  return { bit, bits, ue, se };
}

/** Reads the size and the frame rate from the first H.264 parameter set in a piece of MPEG-TS. */
export function pictureOf(ts: Uint8Array): Picture | undefined {
  try {
    // Only the payload of each 188-byte packet: the header would cut a parameter set in two.
    const pay: number[] = [];
    for (let i = 0; i + 188 <= ts.length; i += 188) {
      if (ts[i] !== 0x47) return undefined;
      const adapt = (ts[i + 3]! >> 4) & 3;
      let from = i + 4;
      if (adapt & 2) from += 1 + ts[i + 4]!;
      if (adapt & 1) for (let j = from; j < i + 188; j++) pay.push(ts[j]!);
    }
    let at = -1;
    for (let i = 0; i + 4 < pay.length; i++)
      if (pay[i] === 0 && pay[i + 1] === 0 && pay[i + 2] === 1 && (pay[i + 3]! & 0x1f) === 7) {
        at = i + 4;
        break;
      }
    if (at < 0) return undefined;
    const raw: number[] = [];
    for (let i = at; i < Math.min(at + 120, pay.length); i++) {
      if (i > at + 1 && pay[i - 2] === 0 && pay[i - 1] === 0 && pay[i] === 3) continue;
      raw.push(pay[i]!);
    }
    const r = bitReader(Uint8Array.from(raw));
    const profile = r.bits(8);
    r.bits(16);
    r.ue();
    let chroma = 1;
    if ([100, 110, 122, 244, 44, 83, 86, 118, 128, 138, 139, 134, 135].includes(profile)) {
      chroma = r.ue();
      if (chroma === 3) r.bit();
      r.ue();
      r.ue();
      r.bit();
      if (r.bit())
        for (let i = 0; i < (chroma !== 3 ? 8 : 12); i++)
          if (r.bit()) {
            let last = 8;
            let next = 8;
            for (let j = 0; j < (i < 6 ? 16 : 64); j++) {
              if (next) next = (last + r.se() + 256) % 256;
              last = next || last;
            }
          }
    }
    r.ue();
    const order = r.ue();
    if (order === 0) r.ue();
    else if (order === 1) {
      r.bit();
      r.se();
      r.se();
      const n = r.ue();
      for (let i = 0; i < n; i++) r.se();
    }
    r.ue();
    r.bit();
    const w = r.ue() + 1;
    const hMap = r.ue() + 1;
    const frameOnly = r.bit();
    if (!frameOnly) r.bit();
    r.bit();
    let crop = 0;
    if (r.bit()) {
      r.ue();
      r.ue();
      r.ue();
      crop = r.ue();
    }
    const unit = chroma === 1 ? 2 : 1;
    const height = hMap * 16 * (2 - frameOnly) - crop * unit * (2 - frameOnly);
    let fps = 0;
    if (r.bit()) {
      if (r.bit()) {
        if (r.bits(8) === 255) r.bits(32);
      }
      if (r.bit()) r.bit();
      if (r.bit()) {
        r.bits(4);
        if (r.bit()) r.bits(24);
      }
      if (r.bit()) {
        r.ue();
        r.ue();
      }
      if (r.bit()) {
        const ticks = r.bits(32);
        const scale = r.bits(32);
        if (ticks) fps = scale / (2 * ticks);
      }
    }
    return w > 0 && height >= 120 ? { height, fps: Math.round(fps) } : undefined;
  } catch {
    return undefined;
  }
}

/** Resolves if this link gives video to this page: playlist, playlist, first piece. */
export async function reach(url: string, signal: AbortSignal): Promise<Picture | void> {
  let at = url;
  let declared: Picture | undefined;
  for (let depth = 0; depth < 4; depth++) {
    const res = await fetch(at, { signal });
    if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
    const reader = res.body.getReader();
    const first = await reader.read();
    if (!first.value?.length) throw new Error('Empty');
    const decoder = new TextDecoder();
    let text = decoder.decode(first.value, { stream: true });
    // Not a playlist: this is the video itself, and its start is enough.
    if (!text.startsWith('#EXTM3U')) {
      if (/^\s*</.test(text)) {
        void reader.cancel();
        throw new Error('A page, not video');
      }
      // A little more of it, when the first read was short, to reach the parameter set.
      const got: Uint8Array[] = [first.value];
      let size = first.value.length;
      while (size < 24_000) {
        const more = await reader.read();
        if (more.done || !more.value) break;
        got.push(more.value);
        size += more.value.length;
      }
      void reader.cancel();
      const all = new Uint8Array(size);
      let off = 0;
      for (const c of got) {
        all.set(c, off);
        off += c.length;
      }
      return pictureOf(all) ?? declared;
    }
    for (let part = await reader.read(); !part.done; part = await reader.read())
      text += decoder.decode(part.value, { stream: true });
    const lines = text.split('\n').map((line) => line.trim());
    // A master playlist: the biggest picture it offers, and what it says about it.
    let bestAt = -1;
    lines.forEach((line, i) => {
      const size = /RESOLUTION=\d+x(\d+)/.exec(line);
      if (!line.startsWith('#EXT-X-STREAM-INF') || !size) return;
      const height = Number(size[1]);
      const fps = Math.round(Number(/FRAME-RATE=([\d.]+)/.exec(line)?.[1] ?? 0));
      if (!declared || pictureScore({ height, fps }) > pictureScore(declared)) {
        declared = { height, fps };
        bestAt = i;
      }
    });
    const next =
      bestAt >= 0
        ? lines.slice(bestAt + 1).find((line) => line && !line.startsWith('#'))
        : lines.find((line) => line && !line.startsWith('#'));
    if (!next) throw new Error('Empty playlist');
    at = new URL(next, res.url || at).href;
  }
  throw new Error('Too many playlists');
}

/**
 * Takes the sources as `list` gives them and tries them. `ready` is called with those that
 * answered, a list that only grows at the end, so what is playing never changes place. Resolves
 * with all of them: those, then those not heard from, and last those that failed.
 */
export function asTheyAnswer<T extends { href: string }>(
  list: (add: (batch: T[]) => void) => Promise<unknown>,
  ready: (good: T[]) => void,
  signal?: AbortSignal,
  probe: typeof reach = reach,
  /** Higher is a channel to try first: no picture, however good, goes before it. */
  channel: (source: T) => number = () => 0,
): Promise<T[]> {
  return new Promise((resolve, reject) => {
    const all = new Map<string, T>();
    const good: T[] = [];
    const failed = new Set<T>();
    // The first ones to answer, kept a moment to put the best picture of them in front.
    const held = new Map<T, number>();
    const seen = new Map<T, number>();
    // The channel first, then the picture that was measured, then who answered first.
    const worth = (s: T) => channel(s) * 10_000_000 + (seen.get(s) ?? 0);
    const sortedGood = () => {
      if (good.length > 2)
        good.splice(1, good.length, ...good.slice(1).sort((a, b) => worth(b) - worth(a)));
    };
    const stop = new AbortController();
    let waiting = 0;
    let listed = false;
    let over = false;
    let grace: ReturnType<typeof setTimeout> | undefined;
    let deadline: ReturnType<typeof setTimeout> | undefined;
    const release = () => {
      good.push(
        ...[...held.keys()].sort((a, b) => worth(b) - worth(a) || held.get(a)! - held.get(b)!),
      );
      held.clear();
    };
    const finish = () => {
      if (over) return;
      over = true;
      clearTimeout(grace);
      clearTimeout(deadline);
      stop.abort();
      release();
      sortedGood();
      const rest = [...all.values()].filter((s) => !good.includes(s));
      resolve([
        ...good,
        ...rest.filter((s) => !failed.has(s)),
        ...rest.filter((s) => failed.has(s)),
      ]);
    };
    // With the list whole: nothing left to hear, or nothing to choose between.
    const settle = () => {
      if (listed && (!waiting || all.size < 2)) finish();
    };
    const add = (batch: T[]) => {
      if (over) return;
      for (const source of batch) {
        if (all.has(source.href)) continue;
        const place = all.size;
        all.set(source.href, source);
        deadline ??= setTimeout(finish, DEADLINE);
        if (place >= TRIED) continue;
        waiting++;
        probe(source.href, stop.signal)
          .then(
            (picture) => {
              if (over) return;
              seen.set(source, pictureScore(picture));
              if (picture) pictures.set(source.href, picture);
              if (good.length) {
                good.push(source);
                sortedGood();
                return ready([...good]);
              }
              held.set(source, place);
              grace ??= setTimeout(() => {
                release();
                ready([...good]);
              }, GRACE);
            },
            () => {
              failed.add(source);
              unreachable.add(source.href);
            },
          )
          .finally(() => {
            waiting--;
            settle();
          });
      }
    };
    signal?.addEventListener('abort', finish);
    list(add).then(() => {
      listed = true;
      settle();
    }, reject);
  });
}
