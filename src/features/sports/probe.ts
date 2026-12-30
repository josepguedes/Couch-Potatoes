/**
 * Which of a match's sources to open: each is tried as soon as it is listed, down to the first
 * bytes of video, and the player is handed the first that answers without waiting for the rest.
 */

/** How many are tried; the rest keep their place behind those that answered. */
const TRIED = 12;
/** How long, from the first one listed, the others are still waited on, in ms. */
const DEADLINE = 3_500;
/** Once the first answered, how long a better picture has to answer too, in ms. */
const GRACE = 400;

/** Resolves if this link gives video to this page: playlist, playlist, first piece. */
export async function reach(url: string, signal: AbortSignal): Promise<void> {
  let at = url;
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
      void reader.cancel();
      if (/^\s*</.test(text)) throw new Error('A page, not video');
      return;
    }
    for (let part = await reader.read(); !part.done; part = await reader.read())
      text += decoder.decode(part.value, { stream: true });
    const next = text
      .split('\n')
      .map((line) => line.trim())
      .find((line) => line && !line.startsWith('#'));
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
): Promise<T[]> {
  return new Promise((resolve, reject) => {
    const all = new Map<string, T>();
    const good: T[] = [];
    const failed = new Set<T>();
    // The first ones to answer, kept a moment to put the best picture of them in front.
    const held = new Map<T, number>();
    const stop = new AbortController();
    let waiting = 0;
    let listed = false;
    let over = false;
    let grace: ReturnType<typeof setTimeout> | undefined;
    let deadline: ReturnType<typeof setTimeout> | undefined;
    const release = () => {
      good.push(...[...held.keys()].sort((a, b) => held.get(a)! - held.get(b)!));
      held.clear();
    };
    const finish = () => {
      if (over) return;
      over = true;
      clearTimeout(grace);
      clearTimeout(deadline);
      stop.abort();
      release();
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
            () => {
              if (over) return;
              if (good.length) {
                good.push(source);
                return ready([...good]);
              }
              held.set(source, place);
              grace ??= setTimeout(() => {
                release();
                ready([...good]);
              }, GRACE);
            },
            () => failed.add(source),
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
