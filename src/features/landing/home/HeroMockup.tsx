import { PotatoLogo } from '@/components/PotatoLogo';
import { useI18n } from '@/i18n/i18n';
import { tmdbImage } from '@/lib/tmdb/images';
import { lk } from '../shared';
import { useShowcase } from './useShowcase';

/** A little drawing of the app: top bar, a featured title and a row of posters. */
export function HeroMockup() {
  const { t } = useI18n();
  const items = useShowcase();
  const feature = items[0];
  const row = items.slice(1, 6);
  const backdrop = feature ? tmdbImage(feature.backdrop_path, 'w780') : undefined;

  return (
    <div className="relative mx-auto w-full max-w-xl lg:max-w-none">
      {/* Glow behind the window */}
      <div
        aria-hidden
        className="bg-accent/25 absolute -inset-6 -z-10 rounded-[3rem] blur-3xl sm:-inset-10"
      />

      <div
        aria-hidden
        className="border-border/80 bg-bg overflow-hidden rounded-2xl border shadow-2xl shadow-black/70 lg:[transform:perspective(1600px)_rotateY(-7deg)_rotateX(3deg)]"
      >
        {/* Window bar */}
        <div className="border-border/70 bg-surface flex items-center gap-3 border-b px-4 py-2.5">
          <div className="flex gap-1.5">
            <span className="size-2.5 rounded-full bg-[#ff5f57]" />
            <span className="size-2.5 rounded-full bg-[#febc2e]" />
            <span className="size-2.5 rounded-full bg-[#28c840]" />
          </div>
          <div className="flex items-center gap-2">
            <PotatoLogo className="size-4" />
            <span className="text-muted hidden text-[10px] font-semibold sm:inline">
              {t('app.name')}
            </span>
          </div>
          <div className="ml-auto flex gap-1.5">
            {[26, 22, 28, 20].map((w, i) => (
              <span key={i} className="bg-surface-2 h-1.5 rounded-full" style={{ width: w }} />
            ))}
          </div>
        </div>

        {/* Featured title */}
        <div className="relative aspect-[16/7] overflow-hidden">
          {backdrop ? (
            <img src={backdrop} alt="" className="absolute inset-0 size-full object-cover" />
          ) : (
            <div className="from-surface-2 to-surface absolute inset-0 bg-gradient-to-br" />
          )}
          <div className="from-bg via-bg/50 absolute inset-0 bg-gradient-to-t to-transparent" />
          <div className="from-bg/80 absolute inset-0 bg-gradient-to-r to-transparent" />
          <div className="absolute inset-x-0 bottom-0 flex flex-col gap-2 p-4 sm:p-5">
            <p className="max-w-[70%] truncate text-lg font-extrabold sm:text-2xl">
              {feature?.title ?? feature?.name ?? ''}
            </p>
            <div className="flex gap-2">
              <span className="bg-accent text-bg rounded-md px-3 py-1 text-[10px] font-bold sm:text-xs">
                ▶ Play
              </span>
              <span className="bg-surface-2/80 rounded-md px-3 py-1 text-[10px] font-semibold sm:text-xs">
                + List
              </span>
            </div>
          </div>
        </div>

        {/* Poster row */}
        <div className="p-4 sm:p-5">
          <p className="text-muted mb-2.5 text-[10px] font-semibold tracking-widest uppercase sm:text-xs">
            {t(lk('mock.continue'))}
          </p>
          <div className="grid grid-cols-5 gap-2 sm:gap-3">
            {(row.length ? row : Array.from({ length: 5 }, () => null)).map((m, i) => (
              <div
                key={m?.id ?? i}
                className="bg-surface-2 relative aspect-[2/3] overflow-hidden rounded-md"
              >
                {m && (
                  <img
                    src={tmdbImage(m.poster_path, 'w185')}
                    alt=""
                    loading="lazy"
                    className="size-full object-cover"
                  />
                )}
                {i < 2 && (
                  <span className="absolute inset-x-0 bottom-0 h-1 bg-black/60">
                    <span
                      className="bg-accent block h-full"
                      style={{ width: i === 0 ? '68%' : '34%' }}
                    />
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Floating notes */}
      <div
        aria-hidden
        className="cp-float border-accent/40 bg-surface/95 absolute -top-4 -right-2 flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold shadow-xl shadow-black/50 backdrop-blur sm:-right-6"
      >
        <span className="bg-accent text-bg cp-pulse grid size-5 place-items-center rounded-full text-[11px]">
          ✓
        </span>
        {t(lk('mock.source'))}
      </div>
      <div
        aria-hidden
        style={{ '--d': '-2.5s' } as React.CSSProperties}
        className="cp-float border-border bg-surface/95 absolute -bottom-5 left-2 flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold shadow-xl shadow-black/50 backdrop-blur sm:-left-6"
      >
        <span aria-hidden>💬</span>
        {t(lk('mock.sync'))}
      </div>
    </div>
  );
}
