import { potatoArt } from '@/components/potato';
import { Alert } from '@/components/ui/Alert';
import { Spinner } from '@/components/ui/Spinner';
import { inSeason } from '@/features/christmas/christmas';
import type { MessageKey } from '@/i18n/en';
import { useI18n } from '@/i18n/i18n';
import type { SiteTheme, ThemeMode } from '@/lib/database.types';
import { useSiteThemes, useUpdateTheme } from './hooks';

const MODES: { mode: ThemeMode; label: MessageKey; hint: MessageKey }[] = [
  { mode: 'auto', label: 'themes.mode.auto', hint: 'themes.mode.autoHint' },
  { mode: 'on', label: 'themes.mode.on', hint: 'themes.mode.onHint' },
  { mode: 'off', label: 'themes.mode.off', hint: 'themes.mode.offHint' },
];

function Switch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (on: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
        checked ? 'bg-accent' : 'bg-surface-2 border-border border'
      }`}
    >
      <span
        className={`absolute top-0.5 left-0.5 size-6 rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-5' : ''
        }`}
      />
    </button>
  );
}

/** Is the theme showing on the site right now, given how it is set? */
const liveNow = (theme: SiteTheme) =>
  theme.mode === 'on' || (theme.mode === 'auto' && inSeason(new Date()));

function ChristmasCard({ theme }: { theme: SiteTheme }) {
  const { t } = useI18n();
  const update = useUpdateTheme();
  const live = liveNow(theme);
  const set = (change: { mode?: ThemeMode; snow?: boolean }) =>
    update.mutate({ id: theme.id, ...change });

  return (
    <article className="border-border bg-surface flex flex-col gap-6 rounded-2xl border p-6">
      <div className="flex flex-wrap items-start gap-5">
        <div className="relative grid size-24 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-[#7a1d1d]/70 to-[#1d5a33]/70">
          {/* Always shown in the hat here, whatever the site is showing. */}
          <ChristmasPreview />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-xl font-bold">{t('themes.christmas.name')}</h2>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                live ? 'bg-emerald-500/15 text-emerald-300' : 'bg-white/10 text-white/60'
              }`}
            >
              {t(live ? 'themes.live' : 'themes.notLive')}
            </span>
          </div>
          <p className="text-muted mt-1 text-sm">{t('themes.christmas.about')}</p>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-sm font-medium">{t('themes.activate')}</span>
          <Switch
            checked={live}
            label={t('themes.activate')}
            // The switch forces it on or off; "Automatic" is picked below.
            onChange={(on) => set({ mode: on ? 'on' : 'off' })}
          />
        </div>
      </div>

      <fieldset className="flex flex-col gap-3">
        <legend className="text-xs font-semibold tracking-[0.2em] text-white/50 uppercase">
          {t('themes.when')}
        </legend>
        <div role="radiogroup" className="grid gap-3 sm:grid-cols-3">
          {MODES.map((m) => {
            const active = theme.mode === m.mode;
            return (
              <button
                key={m.mode}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => set({ mode: m.mode })}
                className={`flex flex-col gap-1 rounded-xl border p-4 text-left transition-colors ${
                  active
                    ? 'border-accent bg-accent/10'
                    : 'border-border bg-transparent hover:border-white/30'
                }`}
              >
                <span className={`text-sm font-bold ${active ? 'text-accent' : ''}`}>
                  {t(m.label)}
                </span>
                <span className="text-muted text-xs">{t(m.hint)}</span>
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="border-border flex items-center justify-between gap-4 border-t pt-5">
        <div>
          <p className="text-sm font-semibold">{t('themes.snow')}</p>
          <p className="text-muted text-xs">{t('themes.snowHint')}</p>
        </div>
        <Switch
          checked={theme.snow}
          label={t('themes.snow')}
          onChange={(on) => set({ snow: on })}
        />
      </div>

      {update.isPending && (
        <p className="text-muted flex items-center gap-2 text-xs">
          <Spinner className="size-3" /> {t('themes.saving')}
        </p>
      )}
    </article>
  );
}

function ChristmasPreview() {
  const art = potatoArt(true);
  return (
    <svg
      viewBox={art.viewBox}
      aria-hidden
      className="size-20"
      dangerouslySetInnerHTML={{ __html: art.inner }}
    />
  );
}

export function ThemesAdminPage() {
  const { t } = useI18n();
  const { data, isPending, isError } = useSiteThemes();
  const christmas = data?.find((th) => th.id === 'christmas');

  return (
    <div className="flex flex-col gap-6">
      <p className="text-muted max-w-2xl text-sm">{t('themes.subtitle')}</p>
      {isPending && <Spinner className="size-6" />}
      {isError && <Alert tone="error">{t('themes.loadError')}</Alert>}
      {data && !christmas && <Alert tone="info">{t('themes.missing')}</Alert>}
      {christmas && <ChristmasCard theme={christmas} />}
    </div>
  );
}
