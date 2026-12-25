import { useSyncExternalStore } from 'react';

export type Question = { text: string; yes: string; answer: (ok: boolean) => void };

let question: Question | null = null;
const listeners = new Set<() => void>();
const set = (next: Question | null) => {
  question = next;
  listeners.forEach((l) => l());
};

/** Asks before something that can't be undone, in the app's own window. `yes` names the act. */
export function askFirst(text: string, yes: string): Promise<boolean> {
  question?.answer(false);
  return new Promise((resolve) =>
    set({
      text,
      yes,
      answer: (ok) => {
        set(null);
        resolve(ok);
      },
    }),
  );
}

export const currentQuestion = () => question;

export function useQuestion(): Question | null {
  return useSyncExternalStore((cb) => {
    listeners.add(cb);
    return () => listeners.delete(cb);
  }, currentQuestion);
}
