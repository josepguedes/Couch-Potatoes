import { useState, type FormEvent } from 'react';
import { Avatar } from '@/components/Avatar';
import { toast } from '@/components/toast/toast';
import { Button } from '@/components/ui/Button';
import { PotatoLogo } from '@/components/PotatoLogo';
import { useI18n } from '@/i18n/i18n';
import { useTmdb } from '@/lib/tmdb/hooks';
import { tmdbImage } from '@/lib/tmdb/images';
import type { MediaSummary, Paged } from '@/lib/tmdb/types';
import { MAX_VIEWERS } from './api';
import { useViewers } from './context';
import { useViewerMutations } from './hooks';

/** This week's posters, tilted and dimmed. Still: it costs nothing once drawn. */
function PosterWall() {
  const { data } = useTmdb<Paged<MediaSummary>>('trending/all/week');
  const posters = (data?.results ?? []).flatMap((m) => tmdbImage(m.poster_path, 'w185') ?? []);
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      <div className="absolute -inset-1/4 grid -rotate-12 grid-cols-6 content-center gap-3 opacity-35 sm:grid-cols-10">
        {posters.length > 0 &&
          Array.from({ length: 60 }, (_, i) => (
            <img
              key={i}
              src={posters[(i * 7) % posters.length]}
              alt=""
              loading="lazy"
              className="aspect-2/3 w-full rounded-lg object-cover"
            />
          ))}
      </div>
      <div className="from-bg/70 via-bg/85 to-bg absolute inset-0 bg-radial" />
    </div>
  );
}

/** "Who's watching?": up to 4 viewers per account, each with their own list and progress. */
export function ViewerPicker({ onClose }: { onClose?: () => void }) {
  const { t } = useI18n();
  const { viewers, active, pick } = useViewers();
  const { create, rename, remove } = useViewerMutations();
  const [managing, setManaging] = useState(false);
  const [editing, setEditing] = useState<string | 'new' | null>(null);
  const [name, setName] = useState('');

  const open = (id: string | 'new', current = '') => {
    setEditing(id);
    setName(current);
  };
  const fail = () => toast.error(t('viewers.error'));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const value = name.trim();
    if (!value) return;
    if (editing === 'new') {
      create.mutate(value, {
        onSuccess: () => setEditing(null),
        onError: fail,
      });
    } else if (editing) {
      rename.mutate(
        { id: editing, name: value },
        { onSuccess: () => setEditing(null), onError: fail },
      );
    }
  };

  const del = (id: string, viewerName: string) => {
    if (viewers.length <= 1) return toast.error(t('viewers.last'));
    if (!window.confirm(t('viewers.deleteConfirm', { name: viewerName }))) return;
    remove.mutate(id, { onError: fail });
  };

  return (
    <div className="bg-bg fixed inset-0 z-[90] overflow-hidden">
      <PosterWall />
      <div className="relative grid h-full place-items-center overflow-y-auto p-6">
        <div className="flex w-full max-w-3xl flex-col items-center gap-10 py-10">
          <PotatoLogo className="size-14" />
          <h1 className="text-center text-3xl font-black tracking-tight sm:text-4xl">
            {t('viewers.title')}
          </h1>

          <ul className="flex flex-wrap items-start justify-center gap-6">
            {viewers.map((v) => (
              <li key={v.id} className="flex w-32 flex-col items-center gap-3">
                {editing === v.id ? (
                  <form onSubmit={submit} className="flex flex-col items-center gap-2">
                    <Avatar name={name || v.name} size="xl" />
                    <input
                      autoFocus
                      value={name}
                      maxLength={24}
                      onChange={(e) => setName(e.target.value)}
                      aria-label={t('viewers.name')}
                      className="border-border bg-surface w-32 rounded-lg border px-2 py-1.5 text-center text-sm"
                    />
                    <div className="flex gap-1.5">
                      <Button type="submit" className="min-h-9 px-3">
                        {t('viewers.save')}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        className="min-h-9 px-3"
                        onClick={() => setEditing(null)}
                      >
                        {t('viewers.cancel')}
                      </Button>
                    </div>
                  </form>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => (managing ? open(v.id, v.name) : pick(v.id))}
                      className="group flex flex-col items-center gap-3 focus-visible:outline-offset-8"
                    >
                      <span
                        className={`relative rounded-full ring-4 ring-transparent transition-[transform,box-shadow] group-hover:scale-105 ${
                          v.id === active?.id && !managing
                            ? 'ring-accent/70'
                            : 'group-hover:ring-white/40'
                        }`}
                      >
                        <Avatar name={v.name} size="xl" />
                        {managing && (
                          <span className="absolute inset-0 grid place-items-center rounded-full bg-black/55 text-2xl">
                            ✎
                          </span>
                        )}
                      </span>
                      <span className="text-muted group-hover:text-text max-w-full truncate font-semibold">
                        {v.name}
                      </span>
                    </button>
                    {managing && viewers.length > 1 && (
                      <button
                        type="button"
                        onClick={() => del(v.id, v.name)}
                        className="text-xs font-semibold text-red-300 hover:underline"
                      >
                        {t('viewers.delete')}
                      </button>
                    )}
                  </>
                )}
              </li>
            ))}

            {viewers.length < MAX_VIEWERS && (
              <li className="flex w-32 flex-col items-center gap-3">
                {editing === 'new' ? (
                  <form onSubmit={submit} className="flex flex-col items-center gap-2">
                    <Avatar name={name || '+'} size="xl" />
                    <input
                      autoFocus
                      value={name}
                      maxLength={24}
                      placeholder={t('viewers.name')}
                      onChange={(e) => setName(e.target.value)}
                      aria-label={t('viewers.name')}
                      className="border-border bg-surface w-32 rounded-lg border px-2 py-1.5 text-center text-sm"
                    />
                    <div className="flex gap-1.5">
                      <Button type="submit" className="min-h-9 px-3" loading={create.isPending}>
                        {t('viewers.save')}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        className="min-h-9 px-3"
                        onClick={() => setEditing(null)}
                      >
                        {t('viewers.cancel')}
                      </Button>
                    </div>
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => open('new')}
                    className="group flex flex-col items-center gap-3"
                  >
                    <span className="text-muted grid size-32 place-items-center rounded-full border-2 border-dashed border-white/20 text-5xl transition-colors group-hover:border-white/50 group-hover:text-white">
                      +
                    </span>
                    <span className="text-muted group-hover:text-text font-semibold">
                      {t('viewers.add')}
                    </span>
                  </button>
                )}
              </li>
            )}
          </ul>

          <div className="flex items-center gap-3">
            <Button
              variant="secondary"
              onClick={() => {
                setManaging((m) => !m);
                setEditing(null);
              }}
            >
              {t(managing ? 'viewers.done' : 'viewers.manage')}
            </Button>
            {onClose && (
              <Button variant="ghost" onClick={onClose}>
                {t('common.close')}
              </Button>
            )}
          </div>
          {viewers.length >= MAX_VIEWERS && (
            <p className="text-muted text-sm">{t('viewers.limit')}</p>
          )}
        </div>
      </div>
    </div>
  );
}
