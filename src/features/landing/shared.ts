import type { MessageKey } from '@/i18n/en';

export const primaryBtn =
  'bg-accent text-bg hover:bg-accent-strong inline-flex min-h-11 items-center justify-center gap-2.5 rounded-xl px-5 py-2.5 text-sm font-bold transition-colors';
export const secondaryBtn =
  'border-border hover:border-accent text-text inline-flex min-h-11 items-center justify-center gap-2.5 rounded-xl border px-5 py-2.5 text-sm font-semibold transition-colors';
export const sectionTitle = 'text-3xl font-extrabold tracking-tight';
export const wrap = 'mx-auto max-w-6xl px-4 sm:px-8';

/** Keys are `landing.<id>…`; the t() calls need the full literal type. */
export const lk = (key: string) => `landing.${key}` as MessageKey;
