import { useState } from 'react';
import type { MessageKey } from '@/i18n/en';

export type FormStatus =
  { kind: 'idle' } | { kind: 'loading' } | { kind: 'error'; key: MessageKey } | { kind: 'done' };

export function useFormStatus() {
  const [status, setStatus] = useState<FormStatus>({ kind: 'idle' });
  return {
    status,
    loading: status.kind === 'loading',
    start: () => setStatus({ kind: 'loading' }),
    fail: (key: MessageKey) => setStatus({ kind: 'error', key }),
    done: () => setStatus({ kind: 'done' }),
    reset: () => setStatus({ kind: 'idle' }),
  };
}

export const MIN_PASSWORD_LENGTH = 8;

export function field(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === 'string' ? value : '';
}
