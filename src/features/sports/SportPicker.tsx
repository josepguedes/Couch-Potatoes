import { useState } from 'react';
import { useI18n } from '@/i18n/i18n';
import { competitionName } from './broadcasters';
import { COMPETITIONS } from './schedule';

/** Which sports this viewer wants to hear about. */
export function SportPicker({
  options,
  chosen,
  off,
  onSave,
}: {
  options: { id: string; name: string }[];
  chosen: string[];
  /** Competitions left out. */
  off: string[];
  onSave: (sports: string[], off: string[]) => void;
}) {
  const { t } = useI18n();
  const [picked, setPicked] = useState(() => new Set(chosen));
  const [left, setLeft] = useState(() => new Set(off));
  const flip = (all: Set<string>, id: string) => {
    const next = new Set(all);
    if (!next.delete(id)) next.add(id);
    return next;
  };
  const toggle = (id: string) => setPicked((all) => flip(all, id));
  // Only where there is more than one to choose between.
  const several = options.filter((o) => picked.has(o.id) && (COMPETITIONS[o.id]?.length ?? 0) > 1);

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
      {several.map((o) => (
        <fieldset key={o.id} className="flex flex-wrap gap-2">
          <legend className="text-muted mb-2 text-sm">{o.name}</legend>
          {COMPETITIONS[o.id]!.map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={!left.has(id)}
              onClick={() => setLeft((all) => flip(all, id))}
              className={`h-10 rounded-full border px-4 text-sm font-semibold transition-colors ${
                left.has(id)
                  ? 'bg-text/[0.05] text-muted border-transparent'
                  : 'border-accent bg-accent/15'
              }`}
            >
              {competitionName(id)}
            </button>
          ))}
        </fieldset>
      ))}
      <button
        type="button"
        disabled={!picked.size}
        onClick={() => onSave([...picked], [...left])}
        className="bg-accent text-bg hover:bg-accent-strong h-11 self-start rounded-full px-8 text-sm font-bold transition-[background-color,scale] active:scale-95 disabled:opacity-40"
      >
        {t('sports.save')}
      </button>
    </section>
  );
}
