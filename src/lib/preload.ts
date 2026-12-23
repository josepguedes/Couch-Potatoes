/**
 * Image preloading: pages wait (behind the potato loader) until the images they open
 * with are downloaded and decoded, so nothing pops in half-drawn. Never hangs: a slow
 * or broken image counts as done after a timeout.
 */
import { useEffect, useState } from 'react';
import { onPhone } from './phone';

export type ImageSource = { src: string; srcSet?: string; sizes?: string };
type Input = ImageSource | string | null | undefined | false;

const loaded = new Set<string>();
const pending = new Map<string, Promise<void>>();

const keyOf = (i: ImageSource) => `${i.src}|${i.srcSet ?? ''}|${i.sizes ?? ''}`;
const norm = (i: Input): ImageSource | null =>
  !i ? null : typeof i === 'string' ? { src: i } : i.src ? i : null;

/** Has this image (same src / srcset / sizes) finished loading already? */
export const isImageLoaded = (i: Input) => {
  const n = norm(i);
  return !n || loaded.has(keyOf(n));
};

export function markImageLoaded(i: Input): void {
  const n = norm(i);
  if (n) loaded.add(keyOf(n));
}

/**
 * Downloads and decodes an image. With `srcSet` + `sizes` the browser picks the same
 * candidate the real <img> will, so the page's image comes straight from the cache.
 */
export function preloadImage(input: Input, timeoutMs = 8000): Promise<void> {
  const i = norm(input);
  if (!i) return Promise.resolve();
  const key = keyOf(i);
  if (loaded.has(key)) return Promise.resolve();
  const running = pending.get(key);
  if (running) return running;

  const p = new Promise<void>((resolve) => {
    const img = new Image();
    const finish = () => {
      clearTimeout(timer);
      loaded.add(key);
      pending.delete(key);
      resolve();
    };
    const timer = setTimeout(finish, timeoutMs);
    img.onload = () => {
      // decode() so it paints at once, not line by line.
      if (img.decode) img.decode().then(finish, finish);
      else finish();
    };
    img.onerror = finish;
    if (i.sizes) img.sizes = i.sizes;
    if (i.srcSet) img.srcset = i.srcSet;
    img.src = i.src;
  });
  pending.set(key, p);
  return p;
}

/** True once every image is loaded (or timed out). Empty / missing entries are ignored. */
export function useImagesReady(inputs: Input[], timeoutMs = 8000): boolean {
  const list = inputs.map(norm).filter((x): x is ImageSource => x !== null);
  const key = list.map(keyOf).join('\n');
  const done = list.every((i) => loaded.has(keyOf(i)));
  const [, rerender] = useState(0);

  useEffect(() => {
    if (done) return;
    let cancelled = false;
    void Promise.all(list.map((i) => preloadImage(i, timeoutMs))).then(() => {
      if (!cancelled) rerender((n) => n + 1);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` stands for `list`
  }, [key, done, timeoutMs]);

  // A phone app shows the page at once and lets each picture come in at its place.
  return done || onPhone;
}

/**
 * Holds a page back until everything it opens with is there (`ready`), so nothing appears
 * half-filled. Once shown it stays shown (a later refresh never blanks it), and a source
 * that is slow or broken can't hold it for longer than `maxMs`. `key` names the page.
 */
export function usePageReady(ready: boolean, key: string, maxMs = 8000): boolean {
  const [shown, setShown] = useState<string | null>(null);
  useEffect(() => {
    if (shown === key) return;
    const id = setTimeout(() => setShown(key), maxMs);
    return () => clearTimeout(id);
  }, [key, shown, maxMs]);
  if (ready && shown !== key) setShown(key);
  return ready || shown === key;
}
