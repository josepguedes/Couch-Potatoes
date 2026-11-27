import { useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { useEnabledAddons } from '@/features/addons/hooks';
import type { MessageKey } from '@/i18n/en';
import { useI18n } from '@/i18n/i18n';
import { tmdbGet } from '@/lib/tmdb/client';
import { kindOf, titleOf, yearOf, type MediaKind, type MediaSummary } from '@/lib/tmdb/types';
import { runDiagnosis, type Diagnosis, type Level } from './diagnose';

type Pick = { kind: MediaKind; id: number; label: string };

const DOT: Record<Level, string> = {
  ok: 'bg-emerald-400',
  warn: 'bg-amber-400',
  fail: 'bg-red-500',
};
const streamsLevel = (c: Diagnosis['streamsVerdict']): Level =>
  c === 'ok' ? 'ok' : c === 'none_playable' || c === 'none_found' ? 'warn' : 'fail';
const subsLevel = (c: Diagnosis['subsVerdict']): Level =>
  c === 'subs_ok' ? 'ok' : c === 'subs_unusable' || c === 'subs_lang_missing' ? 'warn' : 'fail';

function Verdict({ level, children }: { level: Level; children: React.ReactNode }) {
  return (
    <p className="border-border bg-surface flex items-start gap-3 rounded-lg border p-3 text-sm">
      <span className={`mt-1.5 size-2.5 shrink-0 rounded-full ${DOT[level]}`} />
      <span>{children}</span>
    </p>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-lg font-semibold">{title}</h3>
      {children}
    </section>
  );
}

/** "Why does the site say this title has no source or subtitles?" — one title at a time. */
export function DiagnosePage() {
  const { t, lang } = useI18n();
  const { data: addons = [] } = useEnabledAddons();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Pick[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [picked, setPicked] = useState<Pick | null>(null);
  const [season, setSeason] = useState('1');
  const [episode, setEpisode] = useState('1');
  const [running, setRunning] = useState(false);
  const [report, setReport] = useState<Diagnosis | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onSearch(e: FormEvent) {
    e.preventDefault();
    if (!query.trim()) return;
    setSearching(true);
    setError(null);
    setPicked(null);
    setReport(null);
    try {
      const data = await tmdbGet<{ results: MediaSummary[] }>('search/multi', lang, {
        query: query.trim(),
      });
      setResults(
        data.results
          .filter((m) => m.media_type === 'movie' || m.media_type === 'tv')
          .slice(0, 8)
          .map((m) => ({
            kind: kindOf(m, 'movie'),
            id: m.id,
            label: `${titleOf(m)} (${yearOf(m) || '—'}) · ${t(m.media_type === 'tv' ? 'catalogue.series' : 'catalogue.movie')}`,
          })),
      );
    } catch {
      setError(t('error.generic'));
    } finally {
      setSearching(false);
    }
  }

  async function onRun() {
    if (!picked) return;
    setRunning(true);
    setError(null);
    setReport(null);
    try {
      setReport(
        await runDiagnosis({
          kind: picked.kind,
          tmdbId: picked.id,
          season: Math.max(0, Number(season) || 1),
          episode: Math.max(0, Number(episode) || 1),
          addons,
          lang,
        }),
      );
    } catch {
      setError(t('error.generic'));
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h2 className="text-xl font-semibold">{t('diag.title')}</h2>
        <p className="text-muted text-sm">{t('diag.hint')}</p>
      </div>

      <form onSubmit={onSearch} className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <TextField
          className="flex-1"
          label={t('diag.search')}
          placeholder={t('diag.searchPlaceholder')}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          maxLength={100}
        />
        <Button type="submit" variant="secondary" loading={searching} disabled={!query.trim()}>
          {t('diag.find')}
        </Button>
      </form>

      {results && (
        <ul className="flex flex-col gap-2">
          {results.length === 0 && <li className="text-muted text-sm">{t('diag.noResults')}</li>}
          {results.map((r) => (
            <li key={`${r.kind}-${r.id}`}>
              <button
                type="button"
                onClick={() => {
                  setPicked(r);
                  setReport(null);
                }}
                aria-pressed={picked?.id === r.id && picked.kind === r.kind}
                className={`w-full rounded-lg border px-3 py-2 text-left text-sm ${
                  picked?.id === r.id && picked.kind === r.kind
                    ? 'border-accent bg-accent/10'
                    : 'border-border bg-surface hover:border-accent'
                }`}
              >
                {r.label}
              </button>
            </li>
          ))}
        </ul>
      )}

      {picked && (
        <div className="flex flex-wrap items-end gap-3">
          {picked.kind === 'tv' && (
            <>
              <TextField
                className="w-28"
                label={t('diag.season')}
                inputMode="numeric"
                value={season}
                onChange={(e) => setSeason(e.target.value.replace(/\D/g, '').slice(0, 3))}
              />
              <TextField
                className="w-28"
                label={t('diag.episode')}
                inputMode="numeric"
                value={episode}
                onChange={(e) => setEpisode(e.target.value.replace(/\D/g, '').slice(0, 4))}
              />
            </>
          )}
          <Button onClick={onRun} loading={running}>
            {running ? t('diag.running') : t('diag.run')}
          </Button>
        </div>
      )}

      {error && <Alert tone="error">{error}</Alert>}
      {report && <Result d={report} />}
    </div>
  );
}

function Result({ d }: { d: Diagnosis }) {
  const { t } = useI18n();
  const v = (code: string) => t(`diag.v.${code}` as MessageKey);
  return (
    <div className="flex flex-col gap-8">
      <Section title={`${d.title}${d.year ? ` (${d.year})` : ''}`}>
        <ul className="text-muted flex flex-col gap-1 text-sm">
          <li>
            IMDb (TMDB): <b className="text-text">{d.tmdbImdb ?? '—'}</b> · IMDb (Cinemeta):{' '}
            <b className="text-text">{d.foundImdb ?? '—'}</b>
            {d.tmdbImdb && d.foundImdb && d.tmdbImdb !== d.foundImdb && (
              <span className="text-amber-400"> · {t('diag.imdbDiffers')}</span>
            )}
          </li>
          <li>
            {t('diag.videoId')}: <b className="text-text">{d.videoId ?? '—'}</b> ·{' '}
            {t('diag.release')}: <b className="text-text">{d.releaseDate || '—'}</b>
            {!d.released && <span className="text-amber-400"> · {t('diag.notReleased')}</span>}
          </li>
          <li>
            {t('diag.server')}:{' '}
            <b className="text-text">{d.serverAvailable ? t('diag.yes') : t('diag.no')}</b>
          </li>
        </ul>
      </Section>

      <Section title={t('diag.sources')}>
        <Verdict level={streamsLevel(d.streamsVerdict)}>{v(d.streamsVerdict)}</Verdict>
        {d.streams.map((s) => (
          <div key={s.name} className="border-border bg-surface rounded-lg border p-3 text-sm">
            <p className="font-medium">
              {s.name} <span className="text-muted font-normal">· {s.ms} ms</span>
            </p>
            {s.error ? (
              <p className="text-red-400">{s.error}</p>
            ) : (
              <p className="text-muted">
                {t('diag.found', { n: s.total })} · direct {s.direct} · torrent {s.torrent}
              </p>
            )}
            {s.sample.map((x) => (
              <p key={x} className="text-muted truncate text-xs">
                {x}
              </p>
            ))}
          </div>
        ))}
        {d.ranking.top.length > 0 && (
          <div className="text-sm">
            <p className="text-muted mb-1">
              {t('diag.playable', { n: d.ranking.playable, total: d.ranking.total })}
            </p>
            <ol className="flex list-decimal flex-col gap-1 pl-5">
              {d.ranking.top.map((r) => (
                <li key={r.label}>
                  {r.label} <span className="text-muted">· {r.kind}</span>
                  {r.note && <span className="text-amber-400"> · {r.note}</span>}
                </li>
              ))}
            </ol>
          </div>
        )}
      </Section>

      <Section title={t('diag.subtitles')}>
        <Verdict level={subsLevel(d.subsVerdict)}>{v(d.subsVerdict)}</Verdict>
        {d.subs.map((s) => (
          <div key={s.name} className="border-border bg-surface rounded-lg border p-3 text-sm">
            <p className="font-medium">
              {s.name} <span className="text-muted font-normal">· {s.ms} ms</span>
            </p>
            {s.error ? (
              <p className="text-red-400">{s.error}</p>
            ) : (
              <p className="text-muted">
                {t('diag.found', { n: s.total })}
                {s.langs.length > 0 &&
                  ` · ${s.langs
                    .slice(0, 8)
                    .map((l) => `${l.lang} ${l.n}`)
                    .join(', ')}`}
              </p>
            )}
          </div>
        ))}
        <ul className="flex flex-col gap-1 text-sm">
          {d.langTests.map((l) => (
            <li key={l.lang}>
              <b>{l.lang}</b>:{' '}
              {t('diag.langTest', { listed: l.listed, tested: l.tested, usable: l.usable })}
              {l.error && <span className="text-red-400"> · {l.error}</span>}
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}
