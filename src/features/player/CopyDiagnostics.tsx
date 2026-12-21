import { useState } from 'react';
import { useI18n } from '@/i18n/i18n';
import { diagnosticsReport } from './diagnostics';

export function CopyDiagnostics({ className }: { className: string }) {
  const { t } = useI18n();
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const copy = () =>
    void diagnosticsReport()
      .then((text) => navigator.clipboard.writeText(text))
      .then(
        () => setState('copied'),
        () => setState('failed'),
      );

  return (
    <button type="button" onClick={copy} className={className}>
      {t(
        state === 'copied'
          ? 'player.diagnosticsCopied'
          : state === 'failed'
            ? 'player.diagnosticsFailed'
            : 'player.diagnosticsCopy',
      )}
    </button>
  );
}
