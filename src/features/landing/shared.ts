import type { MessageKey } from '@/i18n/en';
import { useWebPlayer } from '@/features/access/useWebPlayer';

export const primaryBtn =
  'bg-accent text-bg hover:bg-accent-strong app:rounded-full app:px-6 inline-flex min-h-11 items-center justify-center gap-2.5 rounded-xl px-5 py-2.5 text-sm font-bold transition-[color,background-color,scale] active:scale-[0.97]';
export const secondaryBtn =
  'border-border hover:border-accent text-text app:rounded-full app:border-transparent app:bg-white/10 app:px-6 app:hover:border-transparent app:hover:bg-white/18 inline-flex min-h-11 items-center justify-center gap-2.5 rounded-xl border px-5 py-2.5 text-sm font-semibold transition-colors';
export const sectionTitle =
  'text-3xl font-extrabold tracking-tight app:text-4xl app:font-bold app:sm:text-5xl';
export const wrap = 'mx-auto w-full max-w-7xl px-4 sm:px-8';

/** The main call to action: the web player while it is on, the app download while it is paused. */
export function useWebCta() {
  return useWebPlayer()
    ? { to: '/home', key: 'landing.nav.web' as MessageKey }
    : { to: '/download', key: 'landing.nav.getApp' as MessageKey };
}

/** Keys are `landing.<id>…`; the t() calls need the full literal type. */
export const lk = (key: string) => `landing.${key}` as MessageKey;
