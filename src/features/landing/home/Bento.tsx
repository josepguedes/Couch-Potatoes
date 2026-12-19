import type { ReactNode } from 'react';
import { useI18n } from '@/i18n/i18n';
import { tmdbImage } from '@/lib/tmdb/images';
import { lk } from '../shared';
import { useShowcase } from './useShowcase';
import { Reveal } from './Reveal';

function Tile({
  id,
  span,
  delay,
  children,
}: {
  id: 'f1' | 'f2' | 'f3' | 'f4' | 'f5' | 'f6';
  span: string;
  delay: number;
  children: ReactNode;
}) {
  const { t } = useI18n();
  return (
    <Reveal delay={delay} className={span}>
      <article className="cp-tile border-border from-surface to-surface/50 relative flex h-full flex-col gap-5 overflow-hidden rounded-3xl border bg-gradient-to-b p-6 sm:p-7">
        <div aria-hidden className="flex min-h-24 flex-1 flex-col justify-center">
          {children}
        </div>
        <div>
          <h3 className="text-lg font-bold">{t(lk(`${id}.title`))}</h3>
          <p className="text-muted mt-1.5 text-sm leading-relaxed">{t(lk(`${id}.text`))}</p>
        </div>
      </article>
    </Reveal>
  );
}

const SOURCES = [
  { q: '2160p', tag: 'HDR', w: '92%', best: true },
  { q: '1080p', tag: 'WEB-DL', w: '74%', best: false },
  { q: '1080p', tag: 'BluRay', w: '58%', best: false },
  { q: '720p', tag: 'WEB', w: '36%', best: false },
] as const;

function SourcesVisual() {
  const { t } = useI18n();
  return (
    <div className="flex flex-col gap-2">
      {SOURCES.map((s) => (
        <div
          key={s.q + s.tag}
          className={`flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-xs ${
            s.best ? 'border-accent/60 bg-accent/10' : 'border-border bg-bg/40'
          }`}
        >
          <span className="w-12 font-bold">{s.q}</span>
          <span className="text-muted w-16">{s.tag}</span>
          <span className="bg-surface-2 h-1.5 flex-1 overflow-hidden rounded-full">
            <span
              className={`block h-full rounded-full ${s.best ? 'bg-accent' : 'bg-muted/50'}`}
              style={{ width: s.w }}
            />
          </span>
          {s.best && (
            <span className="bg-accent text-bg rounded-full px-2 py-0.5 text-[10px] font-extrabold">
              ★ {t(lk('mock.best'))}
            </span>
          )}
        </div>
      ))}
    </div>
  );
}

function SubtitlesVisual() {
  const { t } = useI18n();
  return (
    <div className="flex flex-col gap-3">
      <div className="from-surface-2 relative grid aspect-video place-items-end overflow-hidden rounded-xl bg-gradient-to-br to-[#0b0d12] p-3">
        <div className="bg-accent/10 absolute -top-6 -right-6 size-24 rounded-full blur-2xl" />
        <div className="relative grid w-full place-items-center">
          <span className="cp-cue rounded bg-black/70 px-2.5 py-1 text-center text-xs font-semibold">
            {t(lk('mock.cue1'))}
          </span>
          <span className="cp-cue cp-cue-b absolute rounded bg-black/70 px-2.5 py-1 text-center text-xs font-semibold">
            {t(lk('mock.cue2'))}
          </span>
        </div>
      </div>
      <div className="flex items-center gap-2 text-[11px] font-semibold">
        <span className="border-accent/50 bg-accent/10 text-accent rounded-md border px-2 py-1">
          PT
        </span>
        <span className="border-border rounded-md border px-2 py-1">PT-BR</span>
        <span className="border-border rounded-md border px-2 py-1">EN</span>
        <span className="text-muted ml-auto tabular-nums">− 0.5 s +</span>
      </div>
    </div>
  );
}

const PROFILES = [
  { key: 'mock.p1', color: 'bg-[#f26d6d]' },
  { key: 'mock.p2', color: 'bg-[#5b9cf5]' },
  { key: 'mock.p3', color: 'bg-[#7ed957]' },
  { key: 'mock.p4', color: 'bg-[#b58cf2]' },
] as const;

function ProfilesVisual() {
  const { t } = useI18n();
  return (
    <div className="grid grid-cols-4 gap-2">
      {PROFILES.map((p, i) => (
        <div key={p.key} className="flex flex-col items-center gap-2">
          <span
            className={`${p.color} text-bg grid size-12 place-items-center rounded-full text-lg font-extrabold shadow-lg ${
              i === 0 ? 'ring-accent ring-2 ring-offset-2 ring-offset-[#141821]' : ''
            }`}
          >
            {t(lk(p.key)).charAt(0)}
          </span>
          <span className="text-muted text-[11px]">{t(lk(p.key))}</span>
        </div>
      ))}
    </div>
  );
}

function ContinueVisual() {
  const items = useShowcase();
  const m = items[2];
  return (
    <div className="border-border bg-bg/40 flex items-center gap-4 rounded-xl border p-3">
      <div className="bg-surface-2 aspect-[2/3] w-16 shrink-0 overflow-hidden rounded-md">
        {m && (
          <img
            src={tmdbImage(m.poster_path, 'w185')}
            alt=""
            loading="lazy"
            className="size-full object-cover"
          />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-bold">{m?.title ?? m?.name ?? ''}</p>
        <div className="bg-surface-2 mt-3 h-1.5 overflow-hidden rounded-full">
          <div className="bg-accent h-full w-[62%] rounded-full" />
        </div>
        <p className="text-accent mt-2 text-[11px] font-bold">▶ 62%</p>
      </div>
    </div>
  );
}

function BrowseVisual() {
  const { t } = useI18n();
  const chips = [
    ['nav.movies', '🎬'],
    ['nav.series', '📺'],
    ['nav.anime', '✨'],
    ['nav.comingSoon', '🗓️'],
    ['nav.news', '📰'],
  ] as const;
  return (
    <div className="flex flex-wrap gap-2">
      {chips.map(([k, icon]) => (
        <span
          key={k}
          className="border-border bg-bg/40 flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold"
        >
          <span aria-hidden>{icon}</span>
          {t(k)}
        </span>
      ))}
    </div>
  );
}

function PlayerVisual() {
  const { t } = useI18n();
  const keys = [
    [['Space'], 'footer.tip.play'],
    [['←', '→'], 'footer.tip.seek'],
    [['F'], 'footer.tip.fullscreen'],
    [['C'], 'footer.tip.subtitles'],
  ] as const;
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {keys.map(([k, label]) => (
        <div
          key={label}
          className="border-border bg-bg/40 flex items-center gap-3 rounded-xl border px-3.5 py-2.5"
        >
          <span className="flex gap-1">
            {k.map((x) => (
              <kbd
                key={x}
                className="border-border bg-surface-2 min-w-7 rounded-md border px-1.5 py-0.5 text-center text-[11px] font-semibold shadow-[0_1px_0_var(--color-border)]"
              >
                {x}
              </kbd>
            ))}
          </span>
          <span className="text-muted text-xs">{t(label)}</span>
        </div>
      ))}
    </div>
  );
}

/** Six feature tiles, each with a small picture of the thing it does. */
export function Bento() {
  return (
    <div className="grid gap-4 lg:grid-cols-6">
      <Tile id="f1" span="lg:col-span-4" delay={0}>
        <SourcesVisual />
      </Tile>
      <Tile id="f2" span="lg:col-span-2" delay={0.08}>
        <SubtitlesVisual />
      </Tile>
      <Tile id="f3" span="lg:col-span-2" delay={0}>
        <ProfilesVisual />
      </Tile>
      <Tile id="f4" span="lg:col-span-2" delay={0.08}>
        <ContinueVisual />
      </Tile>
      <Tile id="f5" span="lg:col-span-2" delay={0.16}>
        <BrowseVisual />
      </Tile>
      <Tile id="f6" span="lg:col-span-6" delay={0}>
        <PlayerVisual />
      </Tile>
    </div>
  );
}
