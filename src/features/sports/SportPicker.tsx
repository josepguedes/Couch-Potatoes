import { useState } from 'react';
import { useI18n } from '@/i18n/i18n';

/** Which sports this viewer wants to hear about. */
export function SportPicker({
  options,
  chosen,
  onSave,
}: {
  options: { id: string; name: string }[];
  chosen: string[];
  onSave: (sports: string[]) => void;
}) {
  const { t } = useI18n();
  const [picked, setPicked] = useState(() => new Set(chosen));
  const toggle = (id: string) =>
    setPicked((all) => {
      const next = new Set(all);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  return (
    <section className="bg-text/[0.06] flex flex-col gap-5 rounded-3xl p-5 sm:p-8">
      <div>
        <h2 className="text-2xl font-semibold tracking-[-0.02em]">{t('sports.pickTitle')}</h2>
        <p className="text-muted text-sm">{t('sports.pickHint')}</p>
      </div>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {options.map((o) => (
          <li key={o.id}>
            <button
              type="button"
              aria-pressed={picked.has(o.id)}
              onClick={() => toggle(o.id)}
              className={`flex min-h-16 w-full items-center justify-between gap-3 rounded-2xl border px-4 text-left font-semibold transition-[background-color,border-color,scale] active:scale-[0.97] ${
                picked.has(o.id)
                  ? 'border-accent bg-accent/15'
                  : 'bg-text/[0.05] hover:bg-text/10 border-transparent'
              }`}
            >
              {o.name}
              {picked.has(o.id) && (
                <span aria-hidden className="text-accent">
                  ✓
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>
      <button
        type="button"
        disabled={!picked.size}
        onClick={() => onSave([...picked])}
        className="bg-accent text-bg hover:bg-accent-strong h-11 self-start rounded-full px-8 text-sm font-bold transition-[background-color,scale] active:scale-95 disabled:opacity-40"
      >
        {t('sports.save')}
      </button>
    </section>
  );
}
