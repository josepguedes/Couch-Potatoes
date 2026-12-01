import { useSyncExternalStore } from 'react';

export type ToastTone = 'success' | 'info' | 'error';

export type ToastAction = { label: string; onClick?: () => void; href?: string };

export type Toast = {
  id: number;
  tone: ToastTone;
  message: string;
  detail?: string;
  action?: ToastAction;
  ms: number;
};

type Options = { detail?: string; action?: ToastAction; ms?: number };

const MAX_VISIBLE = 3;
let toasts: Toast[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function push(tone: ToastTone, message: string, { detail, action, ms }: Options = {}): number {
  const id = nextId++;
  // A repeat of what is already on screen replaces it instead of piling up.
  toasts = [
    ...toasts.filter((t) => !(t.message === message && t.tone === tone)),
    { id, tone, message, detail, action, ms: ms ?? (action ? 6000 : 4000) },
  ].slice(-MAX_VISIBLE);
  emit();
  return id;
}

/** Call from anywhere (hooks, handlers): toast.success('Saved'), toast.error(...). */
export const toast = {
  success: (message: string, options?: Options) => push('success', message, options),
  info: (message: string, options?: Options) => push('info', message, options),
  error: (message: string, options?: Options) => push('error', message, options),
  dismiss(id: number) {
    toasts = toasts.filter((t) => t.id !== id);
    emit();
  },
};

export function useToasts(): Toast[] {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => toasts,
  );
}
