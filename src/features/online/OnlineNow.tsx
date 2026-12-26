import { useEffect, useState } from 'react';
import { Avatar } from '@/components/Avatar';
import { NavIcon } from '@/components/NavIcons';
import { formatRemaining } from '@/features/addons/nextRefresh';
import { useUser } from '@/features/auth/auth-context';
import { useI18n } from '@/i18n/i18n';
import type { AdminUser } from '@/lib/database.types';
import { tmdbImage } from '@/lib/tmdb/images';
import { useOnline } from './live';
import type { Here } from './online';

/** Back office: who has the app open right now, and the film or episode each one is on. */
export function OnlineNow({ users }: { users: AdminUser[] }) {
  const { t } = useI18n();
  const online = useOnline();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  // One card for each device a person is on.
  const here = users
    .flatMap((user) => (online?.[user.id] ?? []).map((at) => ({ user, at })))
    .sort((a, b) => Number(!!b.at.watching) - Number(!!a.at.watching) || b.at.since - a.at.since);
  const count = new Set(here.map((h) => h.user.id)).size;

  return (
    <section>
      <div className="mb-4">
        <h2 className="flex items-center gap-2.5 text-xl font-bold">
          <span className="relative flex size-2.5">
            <span className="absolute inset-0 animate-ping rounded-full bg-emerald-400/60" />
            <span className="relative size-2.5 rounded-full bg-emerald-400" />
          </span>
          {t('admin.online.title')}
          <span className="text-muted text-base font-normal">({count})</span>
        </h2>
        <p className="text-muted text-sm">{t('admin.online.sub')}</p>
      </div>
      {here.length === 0 ? (
        <p className="border-border text-muted rounded-2xl border border-dashed p-6 text-center">
          {t(online ? 'admin.online.empty' : 'admin.online.connecting')}
        </p>
      ) : (
        <ul className="grid items-start gap-3 md:grid-cols-2 xl:grid-cols-3">
          {here.map(({ user, at }) => (
            <Person key={`${user.id} ${at.place}`} user={user} at={at} now={now} />
          ))}
        </ul>
      )}
    </section>
  );
}

function Person({ user, at, now }: { user: AdminUser; at: Here; now: number }) {
  const { t, lang } = useI18n();
  const me = useUser();
  const w = at.watching;
  const picture = tmdbImage(w?.picture, 'w780');
  const ago = (since: number) => formatRemaining(Math.max(0, now - since));

  return (
    <li className="cp-panel flex flex-col overflow-hidden">
      <div className="flex items-center gap-3 p-4">
        <span className="relative">
          <Avatar name={user.display_name} url={user.avatar_url} />
          <span className="bg-surface absolute -right-0.5 -bottom-0.5 grid size-4 place-items-center rounded-full">
            <span className="size-2.5 rounded-full bg-emerald-400" />
          </span>
        </span>
        <div className="min-w-0">
          <p className="truncate font-semibold">
            {user.display_name}{' '}
            {user.id === me.id && (
              <span className="text-muted text-xs font-normal">({t('profile.you')})</span>
            )}
          </p>
          <p className="text-muted truncate text-xs">
            {t(`admin.online.${at.place}`)} · {t('admin.online.since', { time: ago(at.since) })}
          </p>
        </div>
      </div>
      {w ? (
        <div className="relative mt-auto flex min-h-28 items-end overflow-hidden p-4">
          {picture && (
            <img src={picture} alt="" className="absolute inset-0 size-full object-cover" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/50 to-black/10" />
          <div className="relative min-w-0 text-white">
            <p className="text-accent text-xs font-semibold">
              {t(w.onTv ? 'admin.online.watchingTv' : 'admin.online.watching')}
            </p>
            <p className="truncate font-semibold">{w.title}</p>
            <p className="truncate text-xs text-white/70">
              {w.episode !== undefined &&
                `${lang === 'pt' ? 'T' : 'S'}${w.season ?? 1} · E${w.episode} · `}
              {t('admin.online.since', { time: ago(w.since) })}
            </p>
          </div>
        </div>
      ) : (
        <p className="text-muted mt-auto flex items-center gap-2 px-4 pb-4 text-sm">
          <NavIcon name="search" className="size-4" /> {t('admin.online.browsing')}
        </p>
      )}
    </li>
  );
}
