import { useState, type ReactNode } from 'react';
import { clearRemembered } from '@/features/player/cache';
import { loadPrefs, savePrefs, SUBTITLE_SIZES, type SubtitleSize } from '@/features/player/prefs';
import { languageName } from '@/features/player/subtitles';
import { useMyProgress, useWatchlist } from '@/features/library/hooks';
import { useI18n } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/en';
import { useCountUp } from './useCountUp';

function Tile({
  icon,
  value,
  label,
  suffix = '',
}: {
  icon: string;
  value: number;
  label: string;
  suffix?: string;
}) {
  const shown = useCountUp(value);
  return (
    <div className="border-border bg-surface hover:border-accent/60 group relative overflow-hidden rounded-2xl border p-4 transition-colors">
      <span
        aria-hidden
        className="bg-accent/10 group-hover:bg-accent/20 absolute -top-6 -right-6 size-20 rounded-full transition-colors"
      />
      <p aria-hidden className="text-2xl">
        {icon}
      </p>
      <p className="mt-2 text-3xl font-extrabold tabular-nums">
        {shown}
        {suffix && <span className="text-muted ml-1 text-base font-semibold">{suffix}</span>}
      </p>
      <p className="text-muted text-sm">{label}</p>
    </div>
  );
}

/** What this person has going on: watchlist, titles in progress and time watched. */
export function StatsRow() {
  const { t } = useI18n();
  const watchlist = useWatchlist();
  const progress = useMyProgress();
  const rows = progress.data ?? [];
  const minutes = Math.round(rows.reduce((n, r) => n + r.position_seconds, 0) / 60);
  return (
    <div className="grid grid-cols-3 gap-3">
      <Tile icon="🔖" value={watchlist.data?.length ?? 0} label={t('profile.stats.watchlist')} />
      <Tile icon="▶️" value={rows.length} label={t('profile.stats.inProgress')} />
      <Tile
        icon="⏱️"
        value={minutes >= 120 ? Math.round(minutes / 60) : minutes}
        suffix={minutes >= 120 ? 'h' : 'min'}
        label={t('profile.stats.time')}
      />
    </div>
  );
}

const LANGS = ['', 'pt', 'pt-BR', 'en', 'es', 'fr', 'de', 'it', 'ja'];
/** Without region: sources don't tell Brazilian from European Portuguese. */
const AUDIO_LANGS = ['', 'pt', 'en', 'es', 'fr', 'de', 'it', 'ja'];
const SIZES: SubtitleSize[] = ['s', 'm', 'l', 'xl'];

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-border bg-surface rounded-2xl border p-5 sm:p-6">
      <h2 className="mb-4 text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

/** How subtitles look and which language starts on, with a live preview. */
export function PlaybackCard() {
  const { t, lang } = useI18n();
  const [prefs, setPrefs] = useState(() => loadPrefs(lang));
  const [cleared, setCleared] = useState<number | null>(null);
  const update = (patch: Partial<typeof prefs>) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    savePrefs(next);
  };
  const audioLangs = AUDIO_LANGS.includes(prefs.audioLang)
    ? AUDIO_LANGS
    : [...AUDIO_LANGS, prefs.audioLang];
  // A saved language that isn't in the list still shows (and stays selected).
  const langs = LANGS.includes(prefs.subtitleLang) ? LANGS : [...LANGS, prefs.subtitleLang];

  return (
    <Card title={t('profile.playback.title')}>
      <div className="flex flex-col gap-5">
        <div
          className="relative grid h-36 place-items-end overflow-hidden rounded-xl bg-gradient-to-br from-slate-700 via-slate-900 to-black p-4 sm:h-44"
          aria-label={t('profile.playback.preview')}
        >
          <div
            aria-hidden
            className="absolute inset-0 [background-image:radial-gradient(circle_at_30%_30%,rgba(245,181,68,0.25),transparent_55%)]"
          />
          <p
            className={`relative max-w-full text-center leading-snug font-semibold transition-all duration-200 ${SUBTITLE_SIZES[prefs.subtitleSize]} ${
              prefs.subtitleBackground ? 'rounded-md bg-black/75 px-3 py-1' : ''
            }`}
            style={
              prefs.subtitleBackground ? undefined : { textShadow: '0 0 4px #000, 0 2px 4px #000' }
            }
          >
            {t('profile.playback.sample')}
          </p>
        </div>

        <label className="flex flex-col gap-1.5 text-sm font-medium">
          {t('profile.playback.language')}
          <select
            value={prefs.subtitleLang}
            onChange={(e) => update({ subtitleLang: e.target.value })}
            className="border-border bg-bg focus:border-accent min-h-11 rounded-lg border px-3 focus:outline-none"
          >
            {langs.map((code) => (
              <option key={code || 'off'} value={code}>
                {code ? languageName(code, lang) : t('player.off')}
              </option>
            ))}
          </select>
          <span className="text-muted text-xs font-normal">
            {t('profile.playback.languageHint')}
          </span>
        </label>

        <label className="flex flex-col gap-1.5 text-sm font-medium">
          {t('profile.playback.audio')}
          <select
            value={prefs.audioLang}
            onChange={(e) => update({ audioLang: e.target.value })}
            className="border-border bg-bg focus:border-accent min-h-11 rounded-lg border px-3 focus:outline-none"
          >
            {audioLangs.map((code) => (
              <option key={code || 'original'} value={code}>
                {code ? languageName(code, lang) : t('profile.playback.audioOriginal')}
              </option>
            ))}
          </select>
          <span className="text-muted text-xs font-normal">{t('profile.playback.audioHint')}</span>
        </label>

        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">{t('profile.playback.size')}</span>
          <div role="radiogroup" className="bg-bg grid grid-cols-4 gap-1 rounded-lg p-1">
            {SIZES.map((s) => (
              <button
                key={s}
                type="button"
                role="radio"
                aria-checked={prefs.subtitleSize === s}
                onClick={() => update({ subtitleSize: s })}
                className={`min-h-10 rounded-md text-sm font-semibold transition-colors ${
                  prefs.subtitleSize === s ? 'bg-accent text-bg' : 'text-muted hover:text-text'
                }`}
              >
                {t(`player.size.${s}` as MessageKey)}
              </button>
            ))}
          </div>
        </div>

        <label className="flex cursor-pointer items-center justify-between gap-3 text-sm font-medium">
          {t('profile.playback.background')}
          <input
            type="checkbox"
            role="switch"
            checked={prefs.subtitleBackground}
            onChange={(e) => update({ subtitleBackground: e.target.checked })}
            className="accent-accent size-5"
          />
        </label>

        <div className="border-border flex flex-col gap-2 border-t pt-4">
          <p className="text-muted text-xs">{t('profile.playback.forgetHint')}</p>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setCleared(clearRemembered())}
              className="border-border hover:border-accent min-h-10 rounded-lg border px-4 text-sm font-semibold"
            >
              {t('profile.playback.forget')}
            </button>
            <span role="status" className="text-muted text-sm">
              {cleared !== null && t('profile.playback.forgot')}
            </span>
          </div>
        </div>
      </div>
    </Card>
  );
}
