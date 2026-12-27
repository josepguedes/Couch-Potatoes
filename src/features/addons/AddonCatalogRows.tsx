import { useState } from 'react';
import { LoadingImage } from '@/components/ui/LoadingImage';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { PosterSkeleton, Rating } from '@/features/catalogue/PosterCard';
import { EmptyRow, ROW_ITEM, ScrollRow } from '@/features/catalogue/MediaRow';
import { useI18n } from '@/i18n/i18n';
import type { Addon, AddonCatalog } from '@/lib/database.types';
import { LiveChannelDialog } from './LiveChannelDialog';
import { useAddonCatalog, useEnabledAddons } from './hooks';
import { imdbIdOf, listableCatalogs, type CatalogType, type MetaPreview } from './stremio';

/**
 * One row per catalog of every enabled addon, shown to the whole family. Without `type`
 * it lists movie and series catalogs; `tv` (live channels) only when asked for.
 */
export function AddonCatalogRows({
  type,
  headingLevel,
}: {
  type?: CatalogType;
  headingLevel?: 2 | 3;
}) {
  const { data: addons } = useEnabledAddons();
  if (!addons?.length) return null;

  return (
    <>
      {addons.flatMap((addon) =>
        listableCatalogs(addon, type ? [type] : undefined).map((catalog) => (
          <AddonCatalogRow
            key={`${addon.id}:${catalog.type}:${catalog.id}`}
            addon={addon}
            catalog={catalog}
            headingLevel={headingLevel}
          />
        )),
      )}
    </>
  );
}

export function AddonCatalogRow({
  addon,
  catalog,
  headingLevel,
  title,
  aside,
}: {
  addon: Addon;
  catalog: AddonCatalog;
  headingLevel?: 2 | 3;
  /** Instead of the list's own name. */
  title?: string;
  /** Next to the title: the choice of list, which then stays even if this one is empty. */
  aside?: ReactNode;
}) {
  const { t } = useI18n();
  const { data, isPending, isError } = useAddonCatalog(addon, catalog.type, catalog.id);
  const [channel, setChannel] = useState<MetaPreview | null>(null);

  if (!aside && (isError || (!isPending && data.length === 0))) return null; // a broken addon hides quietly

  const kindLabel = t(catalog.type === 'movie' ? 'catalogue.movie' : 'catalogue.series');
  return (
    <ScrollRow
      title={title ?? catalog.name ?? kindLabel}
      subtitle={title ? undefined : t('addons.fromAddon', { name: addon.name })}
      aside={aside}
      headingLevel={headingLevel}
    >
      {!isPending && !data?.length && <EmptyRow />}
      {isPending
        ? Array.from({ length: 8 }, (_, i) => (
            <li key={i} className={ROW_ITEM}>
              <PosterSkeleton />
            </li>
          ))
        : (data ?? []).map((meta, i) => (
            <li key={meta.id} className={ROW_ITEM}>
              <MetaCard
                meta={meta}
                eager={i < 6}
                onOpen={catalog.type === 'tv' ? () => setChannel(meta) : undefined}
              />
            </li>
          ))}
      {channel && (
        <LiveChannelDialog addon={addon} channel={channel} onClose={() => setChannel(null)} />
      )}
    </ScrollRow>
  );
}

function MetaCard({
  meta,
  eager,
  onOpen,
}: {
  meta: MetaPreview;
  eager: boolean;
  onOpen?: () => void;
}) {
  const imdbId = imdbIdOf(meta.id);
  const body = (
    <>
      <div className="bg-surface-2 relative aspect-[2/3] overflow-hidden rounded-xl shadow-lg shadow-black/30 transition-transform duration-500 ease-[cubic-bezier(.22,1,.36,1)] group-hover:scale-[1.03] group-focus-visible:scale-[1.05]">
        {meta.poster ? (
          <LoadingImage
            src={meta.poster}
            alt=""
            loading={eager ? 'eager' : 'lazy'}
            decoding="async"
            referrerPolicy="no-referrer"
            className="size-full object-cover"
          />
        ) : (
          <div className="text-muted grid size-full place-items-center p-3 text-center text-sm">
            {meta.name}
          </div>
        )}
        {meta.imdbRating && (
          <div className="absolute top-2 left-2">
            <Rating value={meta.imdbRating} />
          </div>
        )}
      </div>
      <p className="text-text mt-2 line-clamp-1 text-sm font-medium">{meta.name}</p>
      <p className="text-muted text-xs">{meta.releaseInfo || ' '}</p>
    </>
  );

  // A live channel opens its player; IMDb ids open our details page; other ids have nowhere to go.
  if (onOpen) {
    return (
      <button
        type="button"
        onClick={onOpen}
        title={meta.name}
        className="group block w-full rounded-xl text-left focus-visible:outline-offset-4"
      >
        {body}
      </button>
    );
  }
  return imdbId ? (
    <Link
      to={`/imdb/${imdbId}`}
      title={meta.name}
      className="group block rounded-xl focus-visible:outline-offset-4"
    >
      {body}
    </Link>
  ) : (
    <div title={meta.name} className="group block">
      {body}
    </div>
  );
}
