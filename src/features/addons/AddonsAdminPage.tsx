import { useEffect, useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/Alert';
import { askFirst } from '@/components/confirm/confirm';
import { Button } from '@/components/ui/Button';
import { Spinner } from '@/components/ui/Spinner';
import { TextField } from '@/components/ui/TextField';
import type { MessageKey } from '@/i18n/en';
import { useI18n } from '@/i18n/i18n';
import type { Addon } from '@/lib/database.types';
import {
  useAddons,
  useInstallAddon,
  usePreviewManifest,
  useRemoveAddon,
  useReorderAddons,
  useToggleAddon,
} from './hooks';
import { ManifestError, type ParsedManifest } from './manifest';
import { formatRemaining, lastRefresh, REFRESH_EVERY } from './nextRefresh';
import { checkedHere, useRefreshAddons } from './useAddonRefresh';

/** Turn any failure into a translated message (plus raw detail when it helps). */
function useErrorText() {
  const { t } = useI18n();
  return (err: unknown): string => {
    if (err instanceof ManifestError) {
      const msg = t(`addons.error.${err.code}` as MessageKey);
      return err.code === 'invalidManifest' && err.message !== err.code
        ? `${msg} (${err.message})`
        : msg;
    }
    if (err && typeof err === 'object' && (err as { code?: unknown }).code === '23505') {
      return t('addons.error.duplicate');
    }
    if (err instanceof TypeError) return t('error.generic');
    return `${t('error.generic')} ${err instanceof Error ? err.message : ''}`.trim();
  };
}

export function AddonsAdminPage() {
  const { t } = useI18n();
  const { data: addons, isPending, isError, refetch } = useAddons();

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-3">
        <div>
          <h2 className="text-xl font-semibold">{t('addons.install.title')}</h2>
          <p className="text-muted text-sm">{t('addons.subtitle')}</p>
        </div>
        <InstallForm addons={addons ?? []} />
      </section>

      <section>
        <h2 className="mb-1 text-xl font-semibold">
          {t('addons.installed.title')}{' '}
          {addons && <span className="text-muted text-base font-normal">({addons.length})</span>}
        </h2>
        {addons && addons.length > 0 && <NextRefresh addons={addons} />}
        {isPending ? (
          <Spinner className="text-accent size-8" />
        ) : isError ? (
          <div className="flex flex-col items-start gap-3">
            <Alert tone="error">{t('error.generic')}</Alert>
            <Button variant="secondary" onClick={() => refetch()}>
              {t('common.retry')}
            </Button>
          </div>
        ) : addons.length === 0 ? (
          <p className="border-border text-muted rounded-xl border border-dashed p-6 text-center">
            {t('addons.empty')}
          </p>
        ) : (
          <AddonList addons={addons} />
        )}
      </section>

      <p className="text-muted text-xs">{t('addons.legal')}</p>
    </div>
  );
}

// ─── Install ──────────────────────────────────────────────────────────────────

/** Public addons that cover what the player needs: sources to watch and subtitles. */
const RECOMMENDED: { url: string; name: string; why: MessageKey }[] = [
  {
    url: 'https://torrentio.strem.fun/qualityfilter=scr,cam/manifest.json',
    name: 'Torrentio',
    why: 'addons.recommended.torrentio',
  },
  {
    url: 'https://opensubtitles-v3.strem.io/manifest.json',
    name: 'OpenSubtitles v3',
    why: 'addons.recommended.opensubtitles',
  },
];

function InstallForm({ addons }: { addons: Addon[] }) {
  const { t } = useI18n();
  const errorText = useErrorText();
  const [input, setInput] = useState('');
  const preview = usePreviewManifest();
  const install = useInstallAddon();

  const duplicate =
    preview.data && addons.some((a) => a.manifest_url === preview.data.url)
      ? t('addons.error.duplicate')
      : null;

  function onPreview(e: FormEvent) {
    e.preventDefault();
    install.reset();
    preview.mutate(input);
  }

  function onInstall() {
    if (!preview.data) return;
    const position = addons.reduce((max, a) => Math.max(max, a.position), 0) + 1;
    install.mutate(
      { ...preview.data, position },
      {
        onSuccess: () => {
          setInput('');
          preview.reset();
        },
      },
    );
  }

  function onCancel() {
    preview.reset();
    install.reset();
  }

  const suggestions = RECOMMENDED.filter(
    (r) =>
      !addons.some(
        (a) =>
          a.manifest_url.replace(/\/manifest\.json$/, '') ===
          r.url.replace(/\/manifest\.json$/, ''),
      ),
  );

  return (
    <div className="cp-panel flex flex-col gap-4 p-5">
      <form onSubmit={onPreview} className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <TextField
          className="flex-1"
          label={t('addons.install.label')}
          placeholder="https://example.com/manifest.json"
          hint={t('addons.install.hint')}
          value={input}
          onChange={(e) => {
            setInput(e.target.value);
            if (preview.data || preview.error) preview.reset();
          }}
          error={preview.error ? errorText(preview.error) : undefined}
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          required
        />
        <Button
          type="submit"
          variant="secondary"
          className="sm:mt-7"
          loading={preview.isPending}
          disabled={!input.trim()}
        >
          {t('addons.install.preview')}
        </Button>
      </form>

      {suggestions.length > 0 && !preview.data && (
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold">{t('addons.recommended.title')}</h3>
          <p className="text-muted text-sm">
            {t('addons.recommended.debrid')}{' '}
            <a
              href="https://torrentio.strem.fun/configure"
              target="_blank"
              rel="noreferrer noopener"
              className="text-accent hover:underline"
            >
              torrentio.strem.fun/configure
            </a>
          </p>
          <ul className="flex flex-col gap-2">
            {suggestions.map((r) => (
              <li
                key={r.url}
                className="border-border bg-bg app:border-transparent app:bg-text/5 app:rounded-2xl app:p-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3"
              >
                <div className="min-w-0">
                  <p className="font-medium">{r.name}</p>
                  <p className="text-muted text-sm">{t(r.why)}</p>
                </div>
                <Button
                  variant="secondary"
                  onClick={() => {
                    setInput(r.url);
                    install.reset();
                    preview.mutate(r.url);
                  }}
                >
                  {t('addons.install.preview')}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {preview.data && (
        <div className="border-accent/40 bg-bg app:bg-accent/5 app:rounded-2xl flex flex-col gap-4 rounded-lg border p-4">
          <AddonSummary manifest={preview.data.manifest} url={preview.data.url} />
          {preview.data.manifest.configurationRequired && (
            <Alert tone="info">{t('addons.configRequired')}</Alert>
          )}
          {(duplicate || install.error) && (
            <Alert tone="error">{duplicate ?? errorText(install.error)}</Alert>
          )}
          <div className="flex gap-2">
            <Button onClick={onInstall} loading={install.isPending} disabled={!!duplicate}>
              {t('addons.install.confirm')}
            </Button>
            <Button variant="ghost" onClick={onCancel} disabled={install.isPending}>
              {t('addons.install.cancel')}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Shared bits ──────────────────────────────────────────────────────────────

function AddonLogo({ name, logo }: { name: string; logo: string | null }) {
  const [broken, setBroken] = useState(false);
  if (logo && !broken) {
    return (
      <img
        src={logo}
        alt=""
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setBroken(true)}
        className="bg-surface-2 size-12 shrink-0 rounded-lg object-contain"
      />
    );
  }
  return (
    <div
      aria-hidden
      className="bg-surface-2 text-accent grid size-12 shrink-0 place-items-center rounded-lg text-lg font-bold"
    >
      {name.charAt(0).toUpperCase()}
    </div>
  );
}

function Chips({ items }: { items: string[] }) {
  return (
    <ul className="flex flex-wrap gap-1">
      {items.map((item) => (
        <li key={item} className="bg-surface-2 text-muted rounded-md px-2 py-0.5 text-xs">
          {item}
        </li>
      ))}
    </ul>
  );
}

type SummaryData = Pick<
  ParsedManifest,
  'name' | 'version' | 'description' | 'logo' | 'types' | 'resources' | 'catalogs'
>;

function AddonSummary({ manifest, url }: { manifest: SummaryData; url: string }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-3">
        <AddonLogo name={manifest.name} logo={manifest.logo} />
        <div className="min-w-0">
          <p className="font-semibold">
            {manifest.name}{' '}
            <span className="text-muted text-sm font-normal">v{manifest.version}</span>
          </p>
          {manifest.description && (
            <p className="text-muted line-clamp-3 text-sm">{manifest.description}</p>
          )}
          <p className="text-muted truncate text-xs" title={url}>
            {url}
          </p>
        </div>
      </div>
      <AddonFacts addon={manifest} />
    </div>
  );
}

function AddonFacts({ addon }: { addon: SummaryData }) {
  const { t } = useI18n();
  return (
    <dl className="grid gap-3 text-sm sm:grid-cols-3">
      <div className="flex flex-col gap-1">
        <dt className="text-muted text-xs font-medium uppercase">{t('addons.types')}</dt>
        <dd>
          <Chips items={addon.types} />
        </dd>
      </div>
      <div className="flex flex-col gap-1">
        <dt className="text-muted text-xs font-medium uppercase">{t('addons.resources')}</dt>
        <dd>
          <Chips items={addon.resources} />
        </dd>
      </div>
      <div className="flex flex-col gap-1">
        <dt className="text-muted text-xs font-medium uppercase">
          {t('addons.catalogs', { count: addon.catalogs.length })}
        </dt>
        <dd>
          {addon.catalogs.length === 0 ? (
            <span className="text-muted text-xs">{t('addons.noCatalogs')}</span>
          ) : (
            <Chips items={addon.catalogs.map((c) => `${c.name ?? c.id} · ${c.type}`)} />
          )}
        </dd>
      </div>
    </dl>
  );
}

// ─── Installed list ───────────────────────────────────────────────────────────

/** The addons are read again every 12 hours: when that was, when the next one is, and "now". */
function NextRefresh({ addons }: { addons: Addon[] }) {
  const { t } = useI18n();
  const refresh = useRefreshAddons();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);
  const last = lastRefresh(addons, checkedHere());
  const left = Math.min(REFRESH_EVERY, last + REFRESH_EVERY - now);
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <p className="text-muted text-sm">
        {t('addons.refresh.every')}{' '}
        {t('addons.refresh.last', { time: formatRemaining(Math.max(0, now - last)) })}{' '}
        {left > 0
          ? t('addons.refresh.next', { time: formatRemaining(left) })
          : t('addons.refresh.soon')}
      </p>
      <Button variant="secondary" loading={refresh.isPending} onClick={() => refresh.mutate()}>
        {t('addons.refresh.now')}
      </Button>
    </div>
  );
}

function AddonList({ addons }: { addons: Addon[] }) {
  const { t } = useI18n();
  const errorText = useErrorText();
  const toggle = useToggleAddon();
  const reorder = useReorderAddons();
  const remove = useRemoveAddon();
  const error = toggle.error ?? reorder.error ?? remove.error;

  function move(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= addons.length) return;
    const next = [...addons];
    [next[index], next[target]] = [next[target]!, next[index]!];
    reorder.mutate(next);
  }

  return (
    <div className="flex flex-col gap-3">
      {error && <Alert tone="error">{errorText(error)}</Alert>}
      <ul className="cp-panel divide-border app:divide-text/8 divide-y overflow-hidden">
        {addons.map((addon, i) => (
          <AddonRow
            key={addon.id}
            addon={addon}
            first={i === 0}
            last={i === addons.length - 1}
            reordering={reorder.isPending}
            removing={remove.isPending && remove.variables === addon.id}
            onToggle={() => toggle.mutate({ id: addon.id, enabled: !addon.enabled })}
            onMoveUp={() => move(i, -1)}
            onMoveDown={() => move(i, 1)}
            onRemove={() =>
              void askFirst(
                t('addons.confirmRemove', { name: addon.name }),
                t('addons.remove'),
              ).then((ok) => ok && remove.mutate(addon.id))
            }
          />
        ))}
      </ul>
    </div>
  );
}

type RowProps = {
  addon: Addon;
  first: boolean;
  last: boolean;
  reordering: boolean;
  removing: boolean;
  onToggle: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onRemove: () => void;
};

function AddonRow(p: RowProps) {
  const { t, lang } = useI18n();
  const { addon } = p;
  const busy = p.removing;
  const updated = new Intl.DateTimeFormat(lang === 'pt' ? 'pt-PT' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(addon.updated_at));

  return (
    <li className="flex flex-col gap-3 p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className={`flex min-w-0 flex-1 gap-3 ${addon.enabled ? '' : 'opacity-55'}`}>
          <AddonLogo name={addon.name} logo={addon.logo} />
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-x-2 font-semibold">
              <span className="truncate">{addon.name}</span>
              <span className="text-muted text-sm font-normal">v{addon.version}</span>
              {!addon.enabled && (
                <span className="bg-surface-2 text-muted rounded-md px-2 py-0.5 text-xs font-normal">
                  {t('addons.disabled')}
                </span>
              )}
            </p>
            {addon.description && (
              <p className="text-muted line-clamp-2 text-sm">{addon.description}</p>
            )}
            <p className="text-muted text-xs">{t('addons.updated', { date: updated })}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:justify-end">
          <button
            type="button"
            role="switch"
            aria-checked={addon.enabled}
            aria-label={t('addons.enabledFor', { name: addon.name })}
            onClick={p.onToggle}
            disabled={busy}
            className={`relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-60 ${
              addon.enabled ? 'bg-accent' : 'bg-surface-2 border-border border'
            }`}
          >
            <span
              className={`bg-text absolute top-1/2 left-0.5 size-5 -translate-y-1/2 rounded-full transition-transform ${
                addon.enabled ? 'translate-x-5' : ''
              }`}
            />
          </button>
          <Button
            variant="ghost"
            className="px-2"
            aria-label={t('addons.moveUp')}
            title={t('addons.moveUp')}
            disabled={p.first || p.reordering || busy}
            onClick={p.onMoveUp}
          >
            ↑
          </Button>
          <Button
            variant="ghost"
            className="px-2"
            aria-label={t('addons.moveDown')}
            title={t('addons.moveDown')}
            disabled={p.last || p.reordering || busy}
            onClick={p.onMoveDown}
          >
            ↓
          </Button>
          <Button variant="danger" loading={p.removing} disabled={busy} onClick={p.onRemove}>
            {t('addons.remove')}
          </Button>
        </div>
      </div>

      <details className="group">
        <summary className="text-muted hover:text-text cursor-pointer text-sm select-none">
          {t('addons.details')}
        </summary>
        <div className="mt-3 flex flex-col gap-3">
          <div className="flex flex-col gap-1 text-sm">
            <span className="text-muted text-xs font-medium uppercase">
              {t('addons.manifestUrl')}
            </span>
            <code className="bg-bg rounded-md px-2 py-1 text-xs break-all">
              {addon.manifest_url}
            </code>
          </div>
          <AddonFacts addon={addon} />
        </div>
      </details>
    </li>
  );
}
