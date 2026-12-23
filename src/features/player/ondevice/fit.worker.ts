import { fitAudio, type FitRequest } from './audioFit';

self.onmessage = (e: MessageEvent<{ id: number; request: FitRequest }>) => {
  const { id, request } = e.data;
  let result = null;
  try {
    result = fitAudio(request);
  } catch {
    // no answer from this stretch
  }
  self.postMessage({ id, result });
};
