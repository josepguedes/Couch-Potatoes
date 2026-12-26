import { onPhone } from '@/lib/phone';
import { useState, type ReactNode } from 'react';
import type { MessageKey } from '@/i18n/en';
import { useI18n } from '@/i18n/i18n';
import { CopyDiagnostics } from './CopyDiagnostics';
import { Icon } from './icons';
import type { SubtitleSize } from './prefs';
import type { Problem } from './report';
import { SPEEDS } from './subtitles';

export type Option = { id: string; label: string; hint?: string };
export type MenuPage = 'main' | 'subtitles' | 'style' | 'quality' | 'speed' | 'report';

export type SettingsProps = {
  page: MenuPage;
  onPage: (p: MenuPage) => void;
  audios: Option[];
  /** Languages the file playing doesn't have but another source does (likeliest first). */
  otherAudios: Option[];
  /** "Always prefer Portuguese audio", for every title; null when there is nothing to prefer. */
  preferAudio: { label: string; on: boolean } | null;
  onPreferAudio: (on: boolean) => void;
  audioId: string | null;
  onAudio: (id: string) => void;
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
  /** The viewer says what is wrong; the player tries to put it right. */
  onReport?: (problem: Problem) => void;
  qualities: Option[];
  qualityId: string;
  onQuality: (id: string) => void;
  rate: number;
  onRate: (r: number) => void;
};

const PROBLEMS: [Problem, MessageKey][] = [
  ['wrongTitle', 'player.problem.wrongTitle'],
  ['wrongSubtitles', 'player.problem.wrongSubtitles'],
  ['subtitleSync', 'player.problem.subtitleSync'],
  ['noAudio', 'player.problem.noAudio'],
  ['wontPlay', 'player.problem.wontPlay'],
];

/** Languages of other sources listed before "more languages" is pressed. */
const FEW_AUDIOS = 4;
const RATES = [0.5, 0.75, 1, 1.25, 1.5, 2];
const SIZES: SubtitleSize[] = ['s', 'm', 'l', 'xl'];

export function SettingsMenu(p: SettingsProps) {
  const { t } = useI18n();
  const audioLabel = [...p.audios, ...p.otherAudios].find((a) => a.id === p.audioId)?.label;
  /** Audio and subtitles share the CC button: one is shown at a time. */
  const [tab, setTab] = useState<'audio' | 'subtitles'>('subtitles');
  const [allAudios, setAllAudios] = useState(false);
  const moreAudios = p.otherAudios.length - FEW_AUDIOS;
  const subLabel = p.subtitles.find((s) => s.id === p.subtitleId)?.label ?? t('player.off');

  return (
    <div
      role="menu"
      onClick={(e) => e.stopPropagation()}
      className={`cp-glass-light pc:right-10 pc:bottom-32 pc:w-88 pc:max-h-[min(calc(100%-12rem),34rem)] pc:origin-bottom-right pc:animate-[cp-panel_.22s_cubic-bezier(.22,1,.36,1)] pc:rounded-3xl pc:p-2 pc:[scrollbar-width:thin] pc:[scrollbar-color:rgb(255_255_255/.25)_transparent] absolute right-3 bottom-24 z-[60] max-h-[min(calc(100%-7rem),32rem)] w-[min(92vw,22rem)] overflow-y-auto overscroll-contain rounded-xl bg-neutral-900/95 py-2 text-sm text-white shadow-2xl ring-1 ring-white/10 backdrop-blur`}
    >
      {p.page === 'main' && (
        <>
          <Row
            label={t('player.tracks')}
            value={[audioLabel, subLabel].filter(Boolean).join(' · ')}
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
          {p.onReport && (
            <Row label={t('player.report')} value="" onClick={() => p.onPage('report')} />
          )}
          {onPhone && (
            <CopyDiagnostics className="w-full px-4 py-2.5 text-left hover:bg-white/10" />
          )}
        </>
      )}

      {p.page === 'subtitles' && (
        <Page title={t('player.tracks')} onBack={() => p.onPage('main')}>
          <div
            role="tablist"
            className="mx-3 mb-2 grid grid-cols-2 gap-1 rounded-full bg-white/10 p-1"
          >
            {(['audio', 'subtitles'] as const).map((x) => (
              <button
                key={x}
                type="button"
                role="tab"
                aria-selected={tab === x}
                onClick={() => setTab(x)}
                className={`rounded-full py-2 font-semibold transition-colors ${tab === x ? 'bg-white text-black' : 'text-white/70 hover:text-white'}`}
              >
                {t(`player.${x}`)}
              </button>
            ))}
          </div>
          {tab === 'audio' && (
            <div role="tabpanel" aria-label={t('player.audio')}>
              {p.audios.length + p.otherAudios.length === 0 && (
                <p className="px-4 py-2 text-white/50">{t('player.noAudios')}</p>
              )}
              {[
                ...p.audios,
                ...(allAudios ? p.otherAudios : p.otherAudios.slice(0, FEW_AUDIOS)),
              ].map((a) => (
                <Choice
                  key={a.id}
                  selected={p.audioId === a.id}
                  onClick={() => p.onAudio(a.id)}
                  hint={a.hint}
                >
                  {a.label}
                </Choice>
              ))}
              {!allAudios && moreAudios > 0 && (
                <button
                  type="button"
                  onClick={() => setAllAudios(true)}
                  className="px-4 py-2 pl-12 text-left text-xs text-white/60 hover:text-white"
                >
                  {t('player.audioMore', { n: moreAudios })}
                </button>
              )}
              {p.preferAudio && (
                <label className="mt-1 flex cursor-pointer items-center justify-between gap-3 border-t border-white/10 px-4 py-3">
                  <span className="min-w-0">
                    <span className="block">{p.preferAudio.label}</span>
                    <span className="block text-xs text-white/50">
                      {t('player.audioPreferHint')}
                    </span>
                  </span>
                  <input
                    type="checkbox"
                    role="switch"
                    checked={p.preferAudio.on}
                    onChange={(e) => p.onPreferAudio(e.target.checked)}
                    className="accent-accent size-5 shrink-0"
                  />
                </label>
              )}
            </div>
          )}
          {tab === 'subtitles' && (
            <div role="tabpanel" aria-label={t('player.subtitles')}>
              <Choice selected={p.subtitleId === null} onClick={() => p.onSubtitle(null)}>
                {t('player.off')}
              </Choice>
              {p.subtitles.length === 0 && (
                <p className="px-4 py-2 text-white/50">{t('player.noSubtitles')}</p>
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
                      : s.hint
                  }
                >
                  {s.label}
                </Choice>
              ))}
              {p.onSubtitleNext && (
                <button
                  type="button"
                  onClick={p.onSubtitleNext}
                  className="pc:rounded-full pc:px-4 pc:py-2.5 pc:text-center pc:text-sm pc:font-semibold mx-3 mt-2 mb-1 w-[calc(100%-1.5rem)] rounded-lg bg-white/10 px-3 py-2 text-left text-xs hover:bg-white/20"
                >
                  {t('player.subtitleNext')}
                </button>
              )}
            </div>
          )}
        </Page>
      )}

      {p.page === 'style' && (
        <Page title={t('player.subtitleStyle')} onBack={() => p.onPage('main')}>
          <p className="pc:text-sm pc:normal-case pc:font-medium px-4 pt-1 pb-2 text-xs text-white/50 uppercase">
            {t('player.size')}
          </p>
          <div className="grid grid-cols-4 gap-1 px-3 pb-3">
            {SIZES.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => p.onSubtitleSize(s)}
                className={`pc:rounded-full pc:font-semibold rounded-lg py-2 ${p.subtitleSize === s ? 'bg-white text-black' : 'bg-white/10 hover:bg-white/20'}`}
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
          <p className="pc:text-sm pc:normal-case pc:font-medium px-4 pt-3 pb-2 text-xs text-white/50 uppercase">
            {t('player.subtitleDelay')}
          </p>
          <div className="flex items-center gap-2 px-3 pb-2">
            <button
              type="button"
              onClick={() => p.onSubtitleDelay(Math.round((p.subtitleDelay - 0.25) * 100) / 100)}
              className="pc:rounded-full pc:px-4 rounded-lg bg-white/10 px-3 py-2 hover:bg-white/20"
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
              className="pc:rounded-full pc:px-4 rounded-lg bg-white/10 px-3 py-2 hover:bg-white/20"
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
              <p className="pc:text-sm pc:normal-case pc:font-medium px-4 pt-3 text-xs text-white/50 uppercase">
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

      {p.page === 'report' && p.onReport && (
        <Page title={t('player.report')} onBack={() => p.onPage('main')}>
          <p className="px-4 pb-2 text-xs text-white/50">{t('player.reportHint')}</p>
          {PROBLEMS.map(([problem, key]) => (
            <Choice key={problem} selected={false} onClick={() => p.onReport!(problem)}>
              {t(key)}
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
    </div>
  );
}

function Row({ label, value, onClick }: { label: string; value: string; onClick: () => void }) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className="pc:rounded-2xl pc:py-3 pc:font-medium pc:transition-colors flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-white/10"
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
        className="pc:mb-2 pc:border-0 pc:rounded-2xl pc:py-3 pc:text-base pc:hover:bg-white/10 mb-1 flex w-full items-center gap-2 border-b border-white/10 px-3 pb-2 font-semibold hover:text-white/80"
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
      className="pc:rounded-2xl pc:py-2.5 pc:transition-colors pc:aria-checked:bg-white/10 pc:aria-checked:font-semibold flex w-full items-center gap-3 px-4 py-2 text-left hover:bg-white/10 disabled:opacity-40 disabled:hover:bg-transparent"
    >
      <span className="w-5 shrink-0">
        {selected && <Icon name="check" className="pc:text-accent size-5" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate">{children}</span>
        {hint && <span className="block truncate text-xs text-white/50">{hint}</span>}
      </span>
    </button>
  );
}
