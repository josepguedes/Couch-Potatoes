import { useQuery } from '@tanstack/react-query';
import { useCallback, useMemo, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { Alert } from '@/components/ui/Alert';
import { LoadingImage } from '@/components/ui/LoadingImage';
import { Spinner } from '@/components/ui/Spinner';
import { useEnabledAddons } from '@/features/addons/hooks';
import { isAdminRole } from '@/features/admin/permissions';
import { mediaSupport } from '@/features/player/device';
import { useMyProfile } from '@/features/profiles/hooks';
import { useWarm } from '@/features/sports/useSources';
import { Watch, type Picked } from '@/features/sports/Watch';
import { useI18n } from '@/i18n/i18n';
import type { Addon } from '@/lib/database.types';
import { fetchChannels, tvAddons, useLogoCards, type TvChannel } from './tv';

/** Every live channel the installed addons have, one catalog after the other. */
export function TvPage() {
  const { t } = useI18n();
  const { data: profile, isPending } = useMyProfile();
  const addons = useEnabledAddons();
  if (isPending || addons.isPending) return <Spinner className="text-accent size-8" />;
  // For the owner's account only, for now.
  if (profile?.role !== 'owner') return <Navigate to="/home" replace />;
  const sources = tvAddons(addons.data ?? []);

  return (
    <div className="flex flex-col gap-8">
      {sources.length ? (
        <Channels addons={sources} />
      ) : (
        <p className="border-border text-muted rounded-xl border border-dashed p-6 text-center">
          {t('tv.noAddon')}{' '}
          {isAdminRole(profile?.role) && (
            <Link to="/admin/addons" className="text-accent underline">
              {t('admin.nav.addons')}
            </Link>
          )}
        </p>
      )}
    </div>
  );
}

function Channels({ addons }: { addons: Addon[] }) {
  const { t } = useI18n();
  const [search, setSearch] = useState('');
  const [picked, setPicked] = useState<Picked | null>(null);
  const { warm, cool } = useWarm(addons);
  const canPlayHevc = useMemo(() => mediaSupport().canPlayHevc, []);
  const shelves = useQuery({
    queryKey: ['tv', 'channels', addons.map((a) => [a.id, a.updated_at])],
    queryFn: ({ signal }) => fetchChannels(addons, canPlayHevc, signal),
    staleTime: 10 * 60_000,
    retry: 1,
  });
  const close = useCallback(() => setPicked(null), []);
  const cards = useLogoCards((shelves.data ?? []).flatMap((s) => s.channels));

  const wanted = search.trim().toLowerCase();
  const shown = (shelves.data ?? [])
    .map((s) => ({
      ...s,
      channels: s.channels.filter((c) => c.name.toLowerCase().includes(wanted)),
    }))
    .filter((s) => s.channels.length);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="app:text-5xl app:font-semibold app:tracking-[-0.03em] text-3xl font-bold">
          {t('nav.tv')}
        </h1>
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t('nav.search')}
          aria-label={t('nav.search')}
          className="bg-text/[0.07] focus:bg-text/10 h-10 w-full max-w-xs rounded-full px-5 text-sm transition-colors"
        />
      </div>

      {shelves.isPending ? (
        <Spinner className="text-accent size-8" />
      ) : shelves.isError ? (
        <Alert tone="error">{t('error.generic')}</Alert>
      ) : shown.length === 0 ? (
        <p className="text-muted py-8 text-sm">{t('tv.empty')}</p>
      ) : (
        shown.map((shelf) => (
          <section key={shelf.id} aria-label={shelf.name} className="flex flex-col gap-4">
            <h2 className="flex items-center gap-2.5 text-lg font-bold tracking-tight sm:text-xl">
              <span aria-hidden className="bg-accent app:hidden h-5 w-1 rounded-full" />
              {shelf.name}
              <span className="text-muted text-sm font-normal">{shelf.channels.length}</span>
            </h2>
            <ul className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
              {shelf.channels.map((c) => (
                <li key={c.key}>
                  <ChannelCard
                    channel={cards[c.key] ? { ...c, banner: cards[c.key]! } : c}
                    open={() => setPicked({ title: c.name, poster: c.poster, ids: c.ids })}
                    warm={() => warm(c.ids)}
                    cool={cool}
                  />
                </li>
              ))}
            </ul>
          </section>
        ))
      )}

      {picked && <Watch addons={addons} picked={picked} onNow={undefined} noChat onClose={close} />}
    </>
  );
}

/** A channel's logo on a tile, and its name: the logo is whole, not cropped. */
function ChannelCard({
  channel,
  open,
  warm,
  cool,
}: {
  channel: TvChannel;
  open: () => void;
  warm: () => void;
  cool: () => void;
}) {
  return (
    <button
      type="button"
      onClick={open}
      onPointerEnter={warm}
      onPointerLeave={cool}
      onFocus={warm}
      title={channel.name}
      className="group block w-full rounded-2xl text-left"
    >
      <div className="cp-card relative aspect-video">
        {channel.banner || channel.poster ? (
          <LoadingImage
            src={(channel.banner ?? channel.poster)!}
            alt=""
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            className={`size-full duration-500 ease-[cubic-bezier(.22,1,.36,1)] group-hover:scale-105 ${channel.banner ? 'object-cover' : 'object-contain p-5'}`}
          />
        ) : (
          <p className="from-text/15 to-text/[0.04] absolute inset-0 flex items-center justify-center bg-gradient-to-br p-4 text-center leading-tight font-bold">
            {channel.name}
          </p>
        )}
      </div>
      <p className="mt-3 line-clamp-1 font-semibold">{channel.name}</p>
    </button>
  );
}
