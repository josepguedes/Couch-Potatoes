import type { AudioSync } from '@/features/addons/streamingServer';
import type { FitRequest } from './audioFit';

let worker: Worker | null = null;
let nextId = 0;
const waiting = new Map<number, (r: AudioSync | null) => void>();

/** Runs the fit away from the page, so the video and the buttons never stop for it. */
export function fitInBackground(request: FitRequest): Promise<AudioSync | null> {
  if (!worker) {
    worker = new Worker(new URL('./fit.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<{ id: number; result: AudioSync | null }>) => {
      waiting.get(e.data.id)?.(e.data.result);
      waiting.delete(e.data.id);
    };
    worker.onerror = () => {
      for (const answer of waiting.values()) answer(null);
      waiting.clear();
      worker = null;
    };
  }
  const id = nextId++;
  return new Promise((resolve) => {
    waiting.set(id, resolve);
    worker!.postMessage({ id, request }, [request.pcm.buffer as ArrayBuffer]);
  });
}
