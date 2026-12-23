import { useState } from 'react';
import { LoadingImage } from '@/components/ui/LoadingImage';
import { useI18n } from '@/i18n/i18n';
import { tmdbImage } from '@/lib/tmdb/images';
import type { CastMember } from '@/lib/tmdb/types';
import { initials } from '@/lib/avatar';
import { onPhone } from '@/lib/phone';

function Face({ p, className }: { p: CastMember; className: string }) {
  const img = tmdbImage(p.profile_path, 'w185');
  return img ? (
    // Its own box: the potato shown while it loads stays inside the picture.
    <span className={`relative block overflow-hidden ${className}`}>
      <LoadingImage src={img} alt="" loading="lazy" className="size-full object-cover" />
    </span>
  ) : (
    <div className={`${className} bg-surface-2 text-muted grid place-items-center font-semibold`}>
      {initials(p.name)}
    </div>
  );
}

const PREVIEW = 10;

/** A tidy two-column grid of chips (photo, name, character) that fills the side column. */
export function CastRow({ cast }: { cast: CastMember[] | undefined }) {
  const { t } = useI18n();
  const [all, setAll] = useState(false);
  const people = (cast ?? []).slice(0, 24);
  if (!people.length) return null;
  const shown = all || onPhone ? people : people.slice(0, PREVIEW);

  return (
    <section className="w-full min-w-0 self-start">
      <h2 className="mb-3 flex items-baseline gap-2 text-lg font-semibold sm:text-xl">
        {t('details.cast')}
        <span className="text-muted text-sm font-medium tabular-nums">{people.length}</span>
      </h2>
      <ul className="phone:-mx-4 phone:flex phone:gap-3 phone:overflow-x-auto phone:px-4 phone:[scrollbar-width:none] grid grid-cols-1 gap-2 min-[480px]:grid-cols-2">
        {shown.map((p) => {
          const role = p.character ?? p.roles?.[0]?.character;
          return (
            <li
              key={p.id}
              className="group hover:border-accent/40 phone:w-20 phone:shrink-0 phone:flex-col phone:gap-2 phone:border-0 phone:bg-transparent phone:p-0 phone:text-center flex min-w-0 items-center gap-3 rounded-2xl border border-white/5 bg-white/[0.04] p-2 pr-3 transition-[background-color,border-color,transform] duration-200 hover:-translate-y-0.5 hover:bg-white/[0.08]"
            >
              <Face
                p={p}
                className="group-hover:ring-accent/60 phone:size-18 size-11 shrink-0 overflow-hidden rounded-full text-sm ring-2 ring-white/10 transition-shadow"
              />
              <div className="phone:w-full min-w-0 leading-tight">
                <p className="phone:text-xs truncate text-sm font-semibold">{p.name}</p>
                {role && <p className="text-muted mt-0.5 truncate text-xs">{role}</p>}
              </div>
            </li>
          );
        })}
      </ul>
      {people.length > PREVIEW && !onPhone && (
        <button
          type="button"
          onClick={() => setAll((v) => !v)}
          aria-expanded={all}
          className="hover:border-accent/50 hover:text-accent mt-3 inline-flex min-h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-white/10 text-sm font-semibold text-white/80 transition-colors"
        >
          {all ? t('details.hideCast') : `${t('details.showCast')} (${people.length})`}
        </button>
      )}
    </section>
  );
}
