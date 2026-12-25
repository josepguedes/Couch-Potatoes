import { useI18n } from '@/i18n/i18n';
import { lk, sectionTitle } from '../shared';

const ROWS = ['1', '2', '3', '4', '5', '6', '7'] as const;

/** What Couch Potatoes does that a typical free streaming site doesn't, row by row. */
export function Comparison() {
  const { t } = useI18n();
  return (
    <div className="mt-20">
      <div className="mb-8 text-center">
        <h2 className={sectionTitle}>{t(lk('cmp.title'))}</h2>
        <p className="text-muted mx-auto mt-3 max-w-xl">{t(lk('cmp.sub'))}</p>
      </div>
      <div className="bg-surface/60 overflow-x-auto rounded-[2rem] border border-white/8">
        <table className="w-full min-w-[40rem] border-collapse text-left text-sm">
          <caption className="sr-only">{t(lk('cmp.title'))}</caption>
          <thead>
            <tr className="border-border border-b">
              <th scope="col" className="text-muted w-[24%] px-5 py-4 font-semibold">
                {t(lk('cmp.col.feature'))}
              </th>
              <th scope="col" className="text-accent bg-accent/10 w-[40%] px-5 py-4 font-bold">
                {t('app.name')}
              </th>
              <th scope="col" className="text-muted px-5 py-4 font-semibold">
                {t(lk('cmp.col.others'))}
              </th>
            </tr>
          </thead>
          <tbody>
            {ROWS.map((n) => (
              <tr key={n} className="border-border/60 border-b align-top last:border-b-0">
                <th scope="row" className="px-5 py-4 font-semibold">
                  {t(lk(`cmp.${n}.feature`))}
                </th>
                <td className="bg-accent/10 px-5 py-4 leading-relaxed">
                  <span aria-hidden className="text-accent mr-2 font-bold">
                    ✓
                  </span>
                  {t(lk(`cmp.${n}.us`))}
                </td>
                <td className="text-muted px-5 py-4 leading-relaxed">{t(lk(`cmp.${n}.others`))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-muted mt-3 text-center text-xs">{t(lk('cmp.note'))}</p>
    </div>
  );
}
