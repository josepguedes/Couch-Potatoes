import type { ReactNode } from 'react';

type Tone = 'error' | 'success' | 'info';

const TONES: Record<Tone, string> = {
  error: 'border-danger/50 bg-danger/10 text-danger app:bg-danger/15 app:text-[#ffb4ab]',
  success: 'border-emerald-500/50 bg-emerald-500/10 text-emerald-300 app:text-emerald-200',
  info: 'border-border bg-surface-2 text-text app:bg-text/[0.08]',
};

export function Alert({ tone = 'info', children }: { tone?: Tone; children: ReactNode }) {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`app:rounded-2xl app:border-transparent app:px-4 app:py-3 app:leading-relaxed rounded-lg border px-3 py-2 text-sm ${TONES[tone]} ${tone === 'error' ? 'cp-shake' : ''}`}
    >
      {children}
    </div>
  );
}
