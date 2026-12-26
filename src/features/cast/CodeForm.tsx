import { useState } from 'react';
import { useI18n } from '@/i18n/i18n';
import { readCode } from './protocol';
import { connectTv, lastCode, type TvView } from './tv';

/** Which television: the code on its screen. */
export function CodeForm({ tv, onCancel }: { tv: TvView; onCancel: () => void }) {
  const { t } = useI18n();
  const [typed, setTyped] = useState(lastCode);
  const code = readCode(typed);
  return (
    <form
      className="w-full"
      onSubmit={(e) => {
        e.preventDefault();
        if (code) void connectTv(code);
      }}
    >
      <h2 className="mt-3 text-2xl font-bold">{t('cast.title')}</h2>
      <ol className="mt-4 list-inside list-decimal space-y-2 text-left opacity-90">
        <li>
          {t('cast.step1')} <strong className="whitespace-nowrap">{window.location.host}/tv</strong>
        </li>
        <li>{t('cast.step2')}</li>
      </ol>
      <input
        value={typed}
        onChange={(e) => setTyped(e.target.value)}
        aria-label={t('cast.code')}
        placeholder="ABCD-2345"
        autoCapitalize="characters"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        maxLength={12}
        className="focus:border-accent mt-5 min-h-14 w-full rounded-xl border border-current/20 bg-current/5 px-4 text-center text-2xl font-bold tracking-[0.2em] uppercase focus:outline-none"
      />
      {tv.phase === 'notFound' && (
        <p role="alert" className="mt-3 text-sm text-red-400">
          {t('cast.notFound')}
        </p>
      )}
      <div className="mt-5 flex gap-3">
        <button
          type="button"
          onClick={onCancel}
          className="min-h-12 flex-1 rounded-full bg-current/10 font-semibold"
        >
          {t('cast.cancel')}
        </button>
        <button
          type="submit"
          disabled={!code || tv.phase === 'connecting'}
          className="bg-accent text-bg min-h-12 flex-1 rounded-full font-semibold disabled:opacity-40"
        >
          {t(tv.phase === 'connecting' ? 'cast.connecting' : 'cast.connect')}
        </button>
      </div>
    </form>
  );
}
