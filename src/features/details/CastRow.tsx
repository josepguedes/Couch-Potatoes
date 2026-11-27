import { LoadingImage } from '@/components/ui/LoadingImage';
import { useI18n } from '@/i18n/i18n';
import { tmdbImage } from '@/lib/tmdb/images';
import type { CastMember } from '@/lib/tmdb/types';
import { initials } from '@/lib/avatar';

export function CastRow({ cast }: { cast: CastMember[] | undefined }) {
  const { t } = useI18n();
  const people = (cast ?? []).slice(0, 18);
  if (!people.length) return null;

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold sm:text-xl">{t('details.cast')}</h2>
      <ul className="flex [scrollbar-width:none] gap-3 overflow-x-auto pb-2 [&::-webkit-scrollbar]:hidden">
        {people.map((p) => {
          const role = p.character ?? p.roles?.[0]?.character;
          const img = tmdbImage(p.profile_path, 'w185');
          return (
            <li key={p.id} className="w-28 shrink-0 sm:w-32">
              <div className="bg-surface-2 relative aspect-[2/3] overflow-hidden rounded-xl">
                {img ? (
                  <LoadingImage
                    src={img}
                    alt=""
                    loading="lazy"
                    className="size-full object-cover"
                  />
                ) : (
                  <div className="text-muted grid size-full place-items-center text-2xl font-semibold">
                    {initials(p.name)}
                  </div>
                )}
              </div>
              <p className="mt-2 line-clamp-1 text-sm font-medium">{p.name}</p>
              {role && <p className="text-muted line-clamp-2 text-xs">{role}</p>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
