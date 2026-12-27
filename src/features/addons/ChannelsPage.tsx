import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Alert } from '@/components/ui/Alert';
import { LoadingImage } from '@/components/ui/LoadingImage';
import { Spinner } from '@/components/ui/Spinner';
import { useI18n } from '@/i18n/i18n';
import type { Addon, AddonCatalog } from '@/lib/database.types';
import { useAddonCatalog, useEnabledAddons } from './hooks';
import { LiveChannelDialog } from './LiveChannelDialog';
import { checkServer, getServerUrl } from './streamingServer';
import { fetchPublicChannels, type PublicChannel } from './publicChannels';
import { listableCatalogs, type MetaPreview } from './stremio';

/** Live TV channels of the addons that have them, for every member. */
export function ChannelsPage() {
  const { t } = useI18n();
  const addons = useEnabledAddons();
  const [search, setSearch] = useState('');
  const [picked, setPicked] = useState<{
    addon?: Addon;
    channel: { id: string; name: string };
    href?: string;
    headers?: { userAgent?: string; referer?: string };
  } | null>(null);
  const wanted = search.trim().toLowerCase();

  if (addons.isPending) return <Spinner className="text-accent size-8" />;
  const sources = (addons.data ?? []).flatMap((addon) =>
    listableCatalogs(addon, ['tv']).map((catalog) => ({ addon, catalog })),
  );

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="app:text-5xl app:font-semibold app:tracking-[-0.03em] text-3xl font-bold">
          {t('nav.channels')}
        </h1>
        {
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('nav.search')}
            aria-label={t('nav.search')}
            className="bg-text/[0.07] focus:bg-text/10 h-10 w-full max-w-xs rounded-full px-5 text-sm transition-colors"
          />
        }
      </div>

      <PublicChannels
        search={wanted}
        onPick={(c) =>
          setPicked({
            channel: c,
            href: c.href,
            headers: { userAgent: c.userAgent, referer: c.referer },
          })
        }
      />
      {sources.map(({ addon, catalog }) => (
        <ChannelList
          key={`${addon.id}:${catalog.id}`}
          addon={addon}
          catalog={catalog}
          search={wanted}
          onPick={(channel) => setPicked({ addon, channel })}
        />
      ))}

      {picked && (
        <LiveChannelDialog
          addon={picked.addon}
          channel={picked.channel}
          href={picked.href}
          headers={picked.headers}
          onClose={() => setPicked(null)}
        />
      )}
    </div>
  );
}

function ChannelList({
  addon,
  catalog,
  search,
  onPick,
}: {
  addon: Addon;
  catalog: AddonCatalog;
  search: string;
  onPick: (channel: MetaPreview) => void;
}) {
  const { t } = useI18n();
  const { data, isPending, isError } = useAddonCatalog(addon, catalog.type, catalog.id);
  if (isError) return <Alert tone="error">{t('error.generic')}</Alert>;
  const channels = (data ?? []).filter((c) => c.name.toLowerCase().includes(search));

  return (
    <section className="flex flex-col gap-4">
      <p className="text-muted text-sm">
        {t('addons.fromAddon', { name: addon.name })}
        {data && ` · ${t('channels.count', { n: channels.length })}`}
      </p>
      {isPending ? (
        <Grid>
          {Array.from({ length: 12 }, (_, i) => (
            <li key={i} className="cp-card aspect-video animate-pulse" />
          ))}
        </Grid>
      ) : channels.length === 0 ? (
        <p className="text-muted py-8 text-sm">{t('channels.empty')}</p>
      ) : (
        <Grid>
          {channels.map((c) => (
            <li key={c.id}>
              <Channel channel={c} onOpen={() => onPick(c)} />
            </li>
          ))}
        </Grid>
      )}
    </section>
  );
}

const Grid = ({ children }: { children: React.ReactNode }) => (
  <ul className="grid grid-cols-2 gap-x-4 gap-y-6 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
    {children}
  </ul>
);

/** A channel: its logo on a card, and its name (without the "PT:" of the list). */
function Channel({
  channel,
  onOpen,
}: {
  channel: { name: string; poster: string | null; height?: number };
  onOpen: () => void;
}) {
  const name = channel.name.replace(/^\s*pt\s*:\s*/i, '');
  return (
    <button
      type="button"
      onClick={onOpen}
      title={channel.name}
      className="group block w-full rounded-2xl text-left"
    >
      <div className="cp-card relative grid aspect-video place-items-center p-6">
        {channel.poster ? (
          <LoadingImage
            src={channel.poster}
            alt=""
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            className="size-full object-contain duration-500 group-hover:scale-105"
          />
        ) : (
          <span className="text-muted text-center text-sm">{name}</span>
        )}
      </div>
      <p className="mt-3 line-clamp-1 font-semibold">
        {name}
        {channel.height ? (
          <span className="text-muted ml-2 text-xs font-medium">{channel.height}p</span>
        ) : null}
      </p>
    </button>
  );
}

/** Free public channels in Portuguese: there without any addon. */
function PublicChannels({
  search,
  onPick,
}: {
  search: string;
  onPick: (channel: PublicChannel) => void;
}) {
  const { t } = useI18n();
  const { data, isPending, isError } = useQuery({
    queryKey: ['public-channels'],
    queryFn: async ({ signal }) => {
      // With the streaming server up, channels that are off air are left out.
      const server = getServerUrl();
      return fetchPublicChannels(signal, (await checkServer(server)) ? server : null);
    },
    staleTime: 10 * 60_000,
    retry: 1,
  });
  if (isError) return <Alert tone="error">{t('error.generic')}</Alert>;
  const channels = (data ?? []).filter((c) => c.name.toLowerCase().includes(search));

  return (
    <section className="flex flex-col gap-4">
      <p className="text-muted text-sm">
        {t('channels.public')}
        {data && ` · ${t('channels.count', { n: channels.length })}`}
      </p>
      {isPending ? (
        <Grid>
          {Array.from({ length: 12 }, (_, i) => (
            <li key={i} className="cp-card aspect-video animate-pulse" />
          ))}
        </Grid>
      ) : channels.length === 0 ? (
        <p className="text-muted py-8 text-sm">{t('channels.empty')}</p>
      ) : (
        <Grid>
          {channels.map((c) => (
            <li key={c.id}>
              <Channel channel={c} onOpen={() => onPick(c)} />
            </li>
          ))}
        </Grid>
      )}
    </section>
  );
}
