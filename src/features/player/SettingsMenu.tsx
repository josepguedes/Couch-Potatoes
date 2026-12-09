import type { ReactNode } from 'react';
import type { MessageKey } from '@/i18n/en';
import { useI18n } from '@/i18n/i18n';
import { Icon } from './icons';
import type { SubtitleSize } from './prefs';
import { SPEEDS } from './subtitles';
import { isPlayable, streamLabel, type RankedStream } from './ranking';

export type Option = { id: string; label: string; hint?: string };
export type MenuPage = 'main' | 'subtitles' | 'style' | 'quality' | 'speed' | 'source';

export type SettingsProps = {
  page: MenuPage;
  onPage: (p: MenuPage) => void;
  subtitles: Option[];
  subtitleId: string | null;
  onSubtitle: (id: string | null) => void;
  /** The chosen language's files are being checked, or none of them works. */
  subtitleStatus?: 'checking' | 'extracting' | 'failed' | null;
  /** Skip the file on screen for the next working one (absent when there's no other). */
  onSubtitleNext?: () => void;
  subtitleSize: SubtitleSize;
  onSubtitleSize: (s: SubtitleSize) => void;
  subtitleBackground: boolean;
  onSubtitleBackground: (v: boolean) => void;
  subtitleDelay: number;
  onSubtitleDelay: (d: number) => void;
  /** 'auto', 'normal' or a SPEEDS id; null when no subtitle is on screen. */
  subtitleSpeed: string | null;
  /** What "auto" did (synced to the dialogue, speed changed…), if anything. */
  subtitleAutoSpeed: string | null;
  onSubtitleSpeed: (speed: string) => void;
  /** Open the alternative player (it has its own subtitles). */
  onAltPlayer?: () => void;
  /** Opened over the embedded player: sits at the top, clear of its controls. */
  floating?: boolean;
  qualities: Option[];
  qualityId: string;
  onQuality: (id: string) => void;
  rate: number;
  onRate: (r: number) => void;
  sources: RankedStream[];
  currentHref: string | null;
  onSource: (href: string) => void;
};

const RATES = [0.5, 0.75, 1, 1.25, 1.5, 2];
const SIZES: SubtitleSize[] = ['s', 'm', 'l', 'xl'];

export function SettingsMenu(p: SettingsProps) {
  const { t } = useI18n();
  const subLabel = p.subtitles.find((s) => s.id === p.subtitleId)?.label ?? t('player.off');

  return (
    <div
      role="menu"
      onClick={(e) => e.stopPropagation()}
      className={`absolute right-3 z-[60] ${p.floating ? 'top-14' : 'bottom-24'} max-h-[min(calc(100%-7rem),32rem)] w-[min(92vw,22rem)] overflow-y-auto overscroll-contain rounded-xl bg-neutral-900/95 py-2 text-sm text-white shadow-2xl ring-1 ring-white/10 backdrop-blur`}
    >
      {p.page === 'main' && (
        <>
          <Row
            label={t('player.subtitles')}
            value={subLabel}
            onClick={() => p.onPage('subtitles')}
          />
          <Row
            label={t('player.subtitleStyle')}
            value={t(`player.size.${p.subtitleSize}` as MessageKey)}
            onClick={() => p.onPage('style')}
          />
          {p.qualities.length > 1 && (
            <Row
              label={t('player.quality')}
              value={p.qualities.find((q) => q.id === p.qualityId)?.label ?? ''}
              onClick={() => p.onPage('quality')}
            />
          )}
          <Row
            label={t('player.speed')}
            value={p.rate === 1 ? t('player.normal') : `${p.rate}×`}
            onClick={() => p.onPage('speed')}
          />
          <Row
            label={t('player.source')}
            value={(() => {
              const cur = p.sources.find((s) => s.href === p.currentHref);
              return cur ? streamLabel(cur.info) || cur.source : '';
            })()}
            onClick={() => p.onPage('source')}
          />
        </>
      )}

      {p.page === 'subtitles' && (
        <Page title={t('player.subtitles')} onBack={() => p.onPage('main')}>
          <Choice selected={p.subtitleId === null} onClick={() => p.onSubtitle(null)}>
            {t('player.off')}
          </Choice>
          {p.subtitles.length === 0 && (
            <p className="px-4 py-2 text-white/50">{t('player.noSubtitles')}</p>
          )}
          {p.onAltPlayer && (p.subtitles.length === 0 || p.subtitleStatus === 'failed') && (
            <button
              type="button"
              onClick={p.onAltPlayer}
              className="text-accent w-full px-4 py-2 text-left hover:bg-white/10"
            >
              {t('player.altTry')}
            </button>
          )}
          {p.subtitles.map((s) => (
            <Choice
              key={s.id}
              selected={p.subtitleId === s.id}
              onClick={() => p.onSubtitle(s.id)}
              hint={
                p.subtitleId === s.id && p.subtitleStatus
                  ? t(
                      p.subtitleStatus === 'checking'
                        ? 'player.subtitleChecking'
                        : p.subtitleStatus === 'extracting'
                          ? 'player.subtitleExtracting'
                          : 'player.subtitleNone',
                    )
                  : undefined
              }
            >
              {s.label}
            </Choice>
          ))}
          {p.onSubtitleNext && (
            <button
              type="button"
              onClick={p.onSubtitleNext}
              className="mx-3 mt-2 mb-1 w-[calc(100%-1.5rem)] rounded-lg bg-white/10 px-3 py-2 text-left text-xs hover:bg-white/20"
            >
              {t('player.subtitleNext')}
            </button>
          )}
        </Page>
      )}

      {p.page === 'style' && (
        <Page title={t('player.subtitleStyle')} onBack={() => p.onPage('main')}>
          <p className="px-4 pt-1 pb-2 text-xs text-white/50 uppercase">{t('player.size')}</p>
          <div className="grid grid-cols-4 gap-1 px-3 pb-3">
            {SIZES.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => p.onSubtitleSize(s)}
                className={`rounded-lg py-2 ${p.subtitleSize === s ? 'bg-white text-black' : 'bg-white/10 hover:bg-white/20'}`}
              >
                {t(`player.size.${s}` as MessageKey)}
              </button>
            ))}
          </div>
          <Choice
            selected={p.subtitleBackground}
            onClick={() => p.onSubtitleBackground(!p.subtitleBackground)}
          >
            {t('player.subtitleBackground')}
          </Choice>
          <p className="px-4 pt-3 pb-2 text-xs text-white/50 uppercase">
            {t('player.subtitleDelay')}
          </p>
          <div className="flex items-center gap-2 px-3 pb-2">
            <button
              type="button"
              onClick={() => p.onSubtitleDelay(Math.round((p.subtitleDelay - 0.25) * 100) / 100)}
              className="rounded-lg bg-white/10 px-3 py-2 hover:bg-white/20"
            >
              −0.25s
            </button>
            <span className="flex-1 text-center tabular-nums">
              {p.subtitleDelay > 0 ? '+' : ''}
              {p.subtitleDelay.toFixed(2)}s
            </span>
            <button
              type="button"
              onClick={() => p.onSubtitleDelay(Math.round((p.subtitleDelay + 0.25) * 100) / 100)}
              className="rounded-lg bg-white/10 px-3 py-2 hover:bg-white/20"
            >
              +0.25s
            </button>
          </div>
          {p.subtitleDelay !== 0 && (
            <button
              type="button"
              onClick={() => p.onSubtitleDelay(0)}
              className="px-4 py-1 text-xs text-white/60 hover:text-white"
            >
              {t('player.reset')}
            </button>
          )}
          {p.subtitleSpeed !== null && (
            <>
              <p className="px-4 pt-3 text-xs text-white/50 uppercase">
                {t('player.subtitleSpeed')}
              </p>
              <p className="px-4 pb-2 text-xs text-white/40">{t('player.subtitleSpeedHint')}</p>
              <Choice
                selected={p.subtitleSpeed === 'auto'}
                onClick={() => p.onSubtitleSpeed('auto')}
                hint={p.subtitleAutoSpeed ?? undefined}
              >
                {t('player.auto')}
              </Choice>
              <Choice
                selected={p.subtitleSpeed === 'normal'}
                onClick={() => p.onSubtitleSpeed('normal')}
              >
                {t('player.normal')}
              </Choice>
              {SPEEDS.map((s) => (
                <Choice
                  key={s.id}
                  selected={p.subtitleSpeed === s.id}
                  onClick={() => p.onSubtitleSpeed(s.id)}
                >
                  {s.label}
                </Choice>
              ))}
            </>
          )}
        </Page>
      )}

      {p.page === 'quality' && (
        <Page title={t('player.quality')} onBack={() => p.onPage('main')}>
          {p.qualities.map((q) => (
            <Choice key={q.id} selected={p.qualityId === q.id} onClick={() => p.onQuality(q.id)}>
              {q.label}
            </Choice>
          ))}
        </Page>
      )}

      {p.page === 'speed' && (
        <Page title={t('player.speed')} onBack={() => p.onPage('main')}>
          {RATES.map((r) => (
            <Choice key={r} selected={p.rate === r} onClick={() => p.onRate(r)}>
              {r === 1 ? t('player.normal') : `${r}×`}
            </Choice>
          ))}
        </Page>
      )}

      {p.page === 'source' && (
        <Page title={t('player.source')} onBack={() => p.onPage('main')}>
          {p.sources.map((s, i) => {
            const playable = isPlayable(s);
            return (
              <Choice
                key={`${s.href}-${i}`}
                selected={p.currentHref === s.href}
                disabled={!playable}
                onClick={() => p.onSource(s.href)}
                hint={[
                  s.source,
                  !playable
                    ? t(s.kind === 'torrent' ? 'player.needsServer' : 'player.failedBefore')
                    : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              >
                {streamLabel(s.info) || (s.name ?? s.source).split('\n')[0]}
              </Choice>
            );
          })}
        </Page>
      )}
    </div>
  );
}

function Row({ label, value, onClick }: { label: string; value: string; onClick: () => void }) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-white/10"
    >
      <span className="flex-1">{label}</span>
      <span className="max-w-[55%] truncate text-white/60">{value}</span>
      <Icon name="chevron" className="size-4 text-white/60" />
    </button>
  );
}

function Page({
  title,
  onBack,
  children,
}: {
  title: string;
  onBack: () => void;
  children: ReactNode;
}) {
  return (
    <div>
      <button
        type="button"
        onClick={onBack}
        className="mb-1 flex w-full items-center gap-2 border-b border-white/10 px-3 pb-2 font-semibold hover:text-white/80"
      >
        <Icon name="back" className="size-5" /> {title}
      </button>
      {children}
    </div>
  );
}

function Choice({
  selected,
  onClick,
  children,
  hint,
  disabled,
}: {
  selected: boolean;
  onClick: () => void;
  children: ReactNode;
  hint?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="menuitemradio"
      aria-checked={selected}
      disabled={disabled}
      onClick={onClick}
      className="flex w-full items-center gap-3 px-4 py-2 text-left hover:bg-white/10 disabled:opacity-40 disabled:hover:bg-transparent"
    >
      <span className="w-5 shrink-0">{selected && <Icon name="check" className="size-5" />}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate">{children}</span>
        {hint && <span className="block truncate text-xs text-white/50">{hint}</span>}
      </span>
    </button>
  );
}
