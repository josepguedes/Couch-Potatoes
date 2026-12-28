import { NavIcon, type NavIconName } from '@/components/NavIcons';
import { PotatoLogo } from '@/components/PotatoLogo';
import { Icon } from '@/features/player/icons';
import { AvatarArt } from '@/features/viewers/ViewerAvatar';
import { useI18n } from '@/i18n/i18n';
import { onPhone } from '@/lib/phone';
import { tmdbImage } from '@/lib/tmdb/images';
import { lk } from '../shared';
import { useShowcase } from './useShowcase';

const SIDE: NavIconName[] = ['home', 'movies', 'series', 'anime', 'later'];

/**
 * A drawing of the app as it is: sections on the left edge, search on top, a film across the
 * window and what is being watched under it. Every size is a share of its width (`--u`), so it is
 * the same picture on a phone and on a big screen.
 */
export function HeroMockup() {
  const { t } = useI18n();
  const items = useShowcase();
  const feature = items[0];
  const row = items.slice(1, 6);
  const backdrop = feature
    ? tmdbImage(feature.backdrop_path, onPhone ? 'w780' : 'w1280')
    : undefined;

  return (
    <div className="@container relative mx-auto w-full max-w-xl lg:max-w-none">
      <div
        aria-hidden
        className="absolute -inset-x-[14%] -inset-y-[16%] -z-10 bg-[radial-gradient(closest-side,rgb(245_181_68/0.2),rgb(245_181_68/0.12)_55%,transparent)]"
      />
      <div
        aria-hidden
        className="relative aspect-[1/0.88] overflow-hidden rounded-[calc(2.4*var(--u))] bg-[#0c0a09] text-[calc(1.5*var(--u))] text-[#f7f2ea] shadow-2xl ring-1 shadow-black/80 ring-white/12 [--u:1.42cqw] lg:[transform:perspective(1600px)_rotateY(-7deg)_rotateX(3deg)]"
      >
        {backdrop && (
          <img
            src={backdrop}
            alt=""
            className="absolute inset-x-0 top-0 h-[70%] w-full animate-[cp-glow-in_.8s_ease-out] object-cover object-[60%_20%]"
          />
        )}
        <div className="absolute inset-x-0 top-0 h-[70.5%] bg-gradient-to-t from-[#0c0a09] via-[#0c0a09]/25 to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0c0a09]/85 via-[#0c0a09]/25 to-transparent to-70%" />

        {/* Side bar */}
        <div className="absolute inset-y-0 left-0 flex w-[calc(6*var(--u))] flex-col items-center justify-between py-[calc(2*var(--u))]">
          <PotatoLogo className="cp-still size-[calc(3.6*var(--u))]" />
          <div className="flex flex-col gap-[calc(0.9*var(--u))]">
            {SIDE.map((name, i) => (
              <span
                key={name}
                className={`grid size-[calc(4.2*var(--u))] place-items-center rounded-[calc(1.2*var(--u))] ${
                  i === 0 ? 'text-accent bg-white/12' : 'text-white/75'
                }`}
              >
                <NavIcon name={name} className="size-[calc(1.9*var(--u))]" />
              </span>
            ))}
          </div>
          <AvatarArt id="viking" className="size-[calc(3*var(--u))]" />
        </div>

        {/* Search */}
        <div className="absolute top-[calc(2*var(--u))] left-1/2 flex h-[calc(3.4*var(--u))] w-[calc(24*var(--u))] -translate-x-1/2 items-center gap-[calc(0.9*var(--u))] rounded-full bg-black/35 px-[calc(1.4*var(--u))] text-[calc(1.25*var(--u))] text-white/65 ring-1 ring-white/12">
          <NavIcon name="search" className="size-[calc(1.5*var(--u))]" />
          {t('nav.search')}
        </div>

        <div className="absolute right-[calc(2.5*var(--u))] bottom-[calc(2.8*var(--u))] left-[calc(8.5*var(--u))] flex flex-col gap-[calc(3.6*var(--u))]">
          {/* The film */}
          <div className="flex flex-col gap-[calc(1.8*var(--u))]">
            <p className="line-clamp-2 pb-[calc(0.6*var(--u))] text-[calc(4.6*var(--u))] leading-[1.05] font-bold tracking-tight drop-shadow-lg">
              {feature?.title ?? feature?.name ?? ''}
            </p>
            <div className="flex items-center gap-[var(--u)]">
              <span className="bg-accent flex h-[calc(4.2*var(--u))] items-center gap-[calc(0.7*var(--u))] rounded-full px-[calc(2.2*var(--u))] text-[calc(1.6*var(--u))] font-bold text-[#0c0a09]">
                <Icon name="play" className="size-[calc(2*var(--u))]" />
                {t('play.watch')}
              </span>
              {(['plus', 'clapper', 'eye'] as const).map((name) => (
                <span
                  key={name}
                  className="grid size-[calc(4.2*var(--u))] place-items-center rounded-full bg-white/14 ring-1 ring-white/12"
                >
                  <Icon name={name} className="size-[calc(1.9*var(--u))]" />
                </span>
              ))}
            </div>
          </div>

          {/* Being watched */}
          <div>
            <p className="mb-[calc(1.2*var(--u))] text-[calc(1.7*var(--u))] font-bold">
              {t(lk('mock.continue'))}
            </p>
            <div className="grid grid-cols-5 gap-[calc(1.4*var(--u))]">
              {(row.length ? row : Array.from({ length: 5 }, () => null)).map((m, i) => (
                <div
                  key={m?.id ?? i}
                  className="relative aspect-2/3 overflow-hidden rounded-[calc(1.2*var(--u))] bg-white/8 ring-1 ring-white/10"
                >
                  {m && (
                    <img
                      src={tmdbImage(m.poster_path, onPhone ? 'w185' : 'w342')}
                      alt=""
                      className="size-full object-cover"
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 to-transparent to-60%" />
                  <span className="absolute inset-x-[var(--u)] bottom-[calc(0.8*var(--u))] h-[calc(0.3*var(--u))] overflow-hidden rounded-full bg-white/25">
                    <span
                      className="bg-accent block h-full"
                      style={{ width: ['68%', '34%', '82%', '15%', '50%'][i] }}
                    />
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Floating notes */}
      <div
        aria-hidden
        className="cp-float cp-glass cp-glass-still absolute -top-4 right-2 flex items-center gap-2 rounded-full py-2 pr-4 pl-2.5 text-xs font-semibold sm:right-0 sm:text-sm"
      >
        <span className="bg-accent text-bg cp-pulse grid size-6 place-items-center rounded-full">
          <Icon name="check" className="size-4" />
        </span>
        {t(lk('mock.source'))}
      </div>
      <div
        aria-hidden
        style={{ '--d': '-2.5s' } as React.CSSProperties}
        className="cp-float cp-glass cp-glass-still absolute -bottom-5 left-4 flex items-center gap-2 rounded-full py-2 pr-4 pl-3 text-xs font-semibold sm:-left-6 sm:text-sm"
      >
        <Icon name="cc" className="text-accent size-5" />
        {t(lk('mock.sync'))}
      </div>
    </div>
  );
}
