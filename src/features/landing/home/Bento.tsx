import type { ReactNode } from 'react';
import { NavIcon, type NavIconName } from '@/components/NavIcons';
import { Icon } from '@/features/player/icons';
import type { AvatarId } from '@/features/viewers/avatars';
import { AvatarArt } from '@/features/viewers/ViewerAvatar';
import { useI18n } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/en';
import { onPhone } from '@/lib/phone';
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
      <article className="cp-tile bg-surface/70 relative flex h-full flex-col gap-6 overflow-hidden rounded-[2rem] border border-white/8 p-6 sm:p-8">
        <div aria-hidden className="flex min-h-24 flex-1 flex-col justify-center">
          {children}
        </div>
        <div>
          <h3 className="text-xl font-bold tracking-tight">{t(lk(`${id}.title`))}</h3>
          <p className="text-muted mt-2 text-[15px] leading-relaxed">{t(lk(`${id}.text`))}</p>
        </div>
      </article>
    </Reveal>
  );
}

const SOURCES = [
  { q: '2160p', tag: 'HDR', w: '92%', best: true },
  { q: '1080p', tag: 'WEB-DL', w: '74%', best: false },
  { q: '1080p', tag: 'BluRay', w: '58%', best: false },
] as const;

function SourcesVisual() {
  const { t } = useI18n();
  return (
    <div className="flex flex-col gap-2">
      {SOURCES.map((s) => (
        <div
          key={s.q + s.tag}
          className={`flex items-center gap-3 rounded-full px-5 py-3 text-xs ${
            s.best ? 'bg-accent/15 ring-accent/50 ring-1' : 'bg-white/5'
          }`}
        >
          <span className="w-12 font-bold">{s.q}</span>
          <span className="text-muted w-14">{s.tag}</span>
          <span className="h-1 flex-1 overflow-hidden rounded-full bg-white/12">
            <span
              className={`block h-full rounded-full ${s.best ? 'bg-accent' : 'bg-white/35'}`}
              style={{ width: s.w }}
            />
          </span>
          <span className="flex w-14 justify-end">
            {s.best && (
              <span className="bg-accent text-bg rounded-full px-2.5 py-0.5 text-[11px] font-bold">
                {t(lk('mock.best'))}
              </span>
            )}
          </span>
        </div>
      ))}
    </div>
  );
}

/** The player as it is: the film, its line and the few buttons under it. */
function PlayerVisual() {
  const { t } = useI18n();
  const m = useShowcase()[5];
  return (
    <div className="bg-surface-2 relative aspect-video overflow-hidden rounded-3xl ring-1 ring-white/10 lg:aspect-[2/1]">
      {m && (
        <img
          src={tmdbImage(m.backdrop_path, onPhone ? 'w780' : 'w1280')}
          alt=""
          loading="lazy"
          className="absolute inset-0 size-full object-cover object-[center_25%]"
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent" />
      <div className="absolute inset-x-0 bottom-20 grid place-items-center px-6">
        <span className="cp-cue rounded-lg bg-black/60 px-3 py-1 text-center text-sm font-semibold sm:text-lg">
          {t(lk('mock.cue1'))}
        </span>
        <span className="cp-cue cp-cue-b absolute rounded-lg bg-black/60 px-3 py-1 text-center text-sm font-semibold sm:text-lg">
          {t(lk('mock.cue2'))}
        </span>
      </div>
      <div className="absolute inset-x-5 bottom-4 flex flex-col gap-3 sm:inset-x-8 sm:bottom-6">
        <div className="flex items-center gap-3 text-xs font-medium tabular-nums">
          42:10
          <span className="h-1 flex-1 overflow-hidden rounded-full bg-white/25">
            <span className="bg-accent block h-full w-[58%]" />
          </span>
          <span className="text-white/65">-31:04</span>
        </div>
        <div className="flex items-center gap-4 text-white/90">
          <Icon name="pause" className="size-5" />
          <Icon name="volume" className="size-5" />
          <span className="flex-1" />
          <Icon name="episodes" className="size-5" />
          <Icon name="sync" className="text-accent size-5" />
          <Icon name="cc" className="size-5" />
          <Icon name="aspect" className="size-5" />
          <Icon name="fullscreen" className="size-5" />
        </div>
      </div>
    </div>
  );
}

function SubtitlesVisual() {
  return (
    <div className="flex flex-col gap-4">
      {/* The voices in the film, and the lines lying right under them. */}
      <div className="flex h-16 items-center gap-1">
        {[3, 5, 9, 14, 10, 6, 2, 1, 1, 4, 8, 15, 12, 7, 3, 1, 1, 6, 11, 13, 9, 4, 2, 1].map(
          (h, i) => (
            <span
              key={i}
              className={`flex-1 rounded-full ${h > 2 ? 'bg-accent' : 'bg-white/20'}`}
              style={{ height: `${h * 6.5}%` }}
            />
          ),
        )}
      </div>
      <div className="grid grid-cols-[7fr_2fr_6fr_2fr_6fr_1fr] gap-1">
        {[1, 0, 1, 0, 1, 0].map((on, i) => (
          <span key={i} className={`h-2.5 rounded-full ${on ? 'bg-white/70' : ''}`} />
        ))}
      </div>
      <div className="flex gap-2 text-xs font-semibold">
        {['PT', 'PT-BR', 'EN'].map((l, i) => (
          <span
            key={l}
            className={`rounded-full px-3 py-1.5 ${i === 0 ? 'bg-accent text-bg' : 'bg-white/10'}`}
          >
            {l}
          </span>
        ))}
      </div>
    </div>
  );
}

const PROFILES: { key: MessageKey; avatar: AvatarId }[] = [
  { key: 'landing.mock.p1', avatar: 'cool' },
  { key: 'landing.mock.p2', avatar: 'viking' },
  { key: 'landing.mock.p3', avatar: 'pirate' },
  { key: 'landing.mock.p4', avatar: 'cinema' },
];

function ProfilesVisual() {
  const { t } = useI18n();
  return (
    <div className="grid grid-cols-4 gap-3">
      {PROFILES.map((p, i) => (
        <div key={p.key} className="flex flex-col items-center gap-2.5">
          <AvatarArt
            id={p.avatar}
            className={`aspect-square w-full max-w-16 ${
              i === 0 ? 'ring-accent ring-offset-surface ring-3 ring-offset-3' : ''
            }`}
          />
          <span className="text-muted text-xs font-medium">{t(p.key)}</span>
        </div>
      ))}
    </div>
  );
}

function ContinueVisual() {
  const m = useShowcase()[2];
  return (
    <div className="bg-surface-2 relative aspect-video overflow-hidden rounded-3xl ring-1 ring-white/10">
      {m && (
        <img
          src={tmdbImage(m.backdrop_path, 'w780')}
          alt=""
          loading="lazy"
          className="absolute inset-0 size-full object-cover"
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black/85 to-transparent" />
      <div className="absolute inset-x-5 bottom-5">
        <p className="truncate font-bold">{m?.title ?? m?.name ?? ''}</p>
        <div className="mt-2.5 h-1 overflow-hidden rounded-full bg-white/25">
          <div className="bg-accent h-full w-[62%] rounded-full" />
        </div>
      </div>
    </div>
  );
}

const SECTIONS: [MessageKey, NavIconName][] = [
  ['nav.movies', 'movies'],
  ['nav.series', 'series'],
  ['nav.anime', 'anime'],
  ['nav.comingSoon', 'soon'],
  ['nav.search', 'search'],
];

function BrowseVisual() {
  const { t } = useI18n();
  return (
    <div className="grid grid-cols-3 gap-2">
      {SECTIONS.map(([k, icon], i) => (
        <span
          key={k}
          className={`flex flex-col items-center gap-2 rounded-2xl px-1 py-4 text-center text-xs font-semibold ${
            i === 0 ? 'text-accent bg-white/12' : 'bg-white/5 text-white/80'
          }`}
        >
          <NavIcon name={icon} className="size-6" />
          {t(k)}
        </span>
      ))}
    </div>
  );
}

/** Six feature tiles, each with a small picture of the thing it does. */
export function Bento() {
  return (
    <div className="grid gap-4 lg:grid-cols-6">
      <Tile id="f6" span="lg:col-span-6" delay={0}>
        <PlayerVisual />
      </Tile>
      <Tile id="f2" span="lg:col-span-3" delay={0}>
        <SubtitlesVisual />
      </Tile>
      <Tile id="f1" span="lg:col-span-3" delay={0.08}>
        <SourcesVisual />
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
    </div>
  );
}
