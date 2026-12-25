import { useState, type FormEvent } from 'react';
import { Avatar } from '@/components/Avatar';
import { PotatoLogo } from '@/components/PotatoLogo';
import { toast } from '@/components/toast/toast';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/features/auth/auth-context';
import { Icon } from '@/features/player/icons';
import { useI18n } from '@/i18n/i18n';
import type { Viewer } from '@/lib/database.types';
import { useTmdb } from '@/lib/tmdb/hooks';
import { onPhone } from '@/lib/phone';
import { tmdbImage } from '@/lib/tmdb/images';
import type { MediaSummary, Paged } from '@/lib/tmdb/types';
import { MAX_VIEWERS } from './api';
import { AvatarChoices, choiceClass } from './AvatarChoices';
import { AVATAR_IDS, readViewerAvatars, type AvatarId } from './avatars';
import { useViewers } from './context';
import { useViewerMutations } from './hooks';
import { AvatarArt, ViewerAvatar } from './ViewerAvatar';

const FACE = 'size-28 sm:size-32 pc:sm:size-40';
/** The name under a face. */
const NAME =
  'text-muted group-hover:text-text max-w-full truncate text-lg font-semibold transition-colors pc:text-text/75 pc:text-xl';

const FACE_BUTTON =
  'group flex w-28 flex-col items-center gap-4 rounded-2xl focus-visible:outline-offset-8 sm:w-32 pc:sm:w-40 pc:gap-5 pc:outline-none pc:transition-opacity pc:duration-300 pc:group-has-[button:hover]/faces:not-hover:opacity-45';

/** This week's posters, tilted and dimmed. Still: it costs nothing once drawn. */
function PosterWall() {
  const { data } = useTmdb<Paged<MediaSummary>>('trending/all/week');
  const posters = (data?.results ?? []).flatMap((m) => tmdbImage(m.poster_path, 'w185') ?? []);
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      <div className="pc:gap-4 pc:opacity-70 absolute -inset-1/4 grid -rotate-12 grid-cols-6 content-center gap-3 opacity-25 sm:grid-cols-10">
        {posters.length > 0 &&
          Array.from({ length: 60 }, (_, i) => (
            <img
              key={i}
              src={posters[(i * 7) % posters.length]}
              alt=""
              loading="lazy"
              className="pc:rounded-2xl aspect-2/3 w-full rounded-lg object-cover"
            />
          ))}
      </div>
      {onPhone ? (
        <div className="from-bg/80 via-bg/90 to-bg absolute inset-0 bg-radial" />
      ) : (
        // Dark where the faces are, so they stand out; the posters show towards the edges.
        <>
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_65%_70%_at_50%_50%,rgb(12_10_9/0.97),rgb(12_10_9/0.9)_45%,rgb(12_10_9/0.62))]" />
          <div className="absolute inset-0 bg-[radial-gradient(40rem_24rem_at_50%_42%,rgb(245_181_68/0.13),transparent)]" />
          <div className="from-bg absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t to-transparent" />
        </>
      )}
    </div>
  );
}

/** "Who's watching?": up to 4 viewers per account, each with their own list and progress. */
export function ViewerPicker({ onClose }: { onClose?: () => void }) {
  const { t } = useI18n();
  const { viewers, active, pick } = useViewers();
  const [managing, setManaging] = useState(false);
  const [editing, setEditing] = useState<Viewer | 'new' | null>(null);

  return (
    <div className="bg-bg fixed inset-0 z-[90] overflow-hidden">
      <PosterWall />
      {onClose && !editing && !onPhone && (
        <button
          type="button"
          onClick={onClose}
          aria-label={t('common.close')}
          className="cp-glass-light text-text/80 hover:text-text absolute top-6 right-6 z-10 grid size-12 place-items-center rounded-full transition-[color,scale] hover:scale-105"
        >
          <Icon name="plus" className="size-6 rotate-45" />
        </button>
      )}
      <div className="relative grid h-full place-items-center overflow-y-auto px-5 py-10">
        {editing ? (
          <Editor
            key={editing === 'new' ? 'new' : editing.id}
            viewer={editing === 'new' ? null : editing}
            onDone={() => setEditing(null)}
          />
        ) : (
          <div
            key={managing ? 'manage' : 'pick'}
            className="pc:gap-14 flex w-full max-w-4xl animate-[cp-appear_.3s_ease-out] flex-col items-center gap-12"
          >
            <div className="flex flex-col items-center gap-4 text-center">
              <PotatoLogo className="pc:size-16 pc:drop-shadow-[0_10px_28px_rgb(245_181_68/0.35)] size-14" />
              <h1 className="pc:sm:text-6xl text-3xl font-bold tracking-tight sm:text-5xl">
                {t(managing ? 'viewers.manage' : 'viewers.title')}
              </h1>
              {managing && <p className="text-muted">{t('viewers.manageHint')}</p>}
            </div>

            <ul className="group/faces cp-stagger pc:sm:gap-x-12 flex flex-wrap items-start justify-center gap-x-6 gap-y-8 sm:gap-x-9">
              {viewers.map((v) => (
                <li key={v.id}>
                  <button
                    type="button"
                    // Enter goes on with whoever was watching.
                    autoFocus={!onPhone && !managing && v.id === (active?.id ?? viewers[0]?.id)}
                    onClick={() => (managing ? setEditing(v) : pick(v.id))}
                    aria-label={managing ? `${t('viewers.edit')}: ${v.name}` : v.name}
                    className={FACE_BUTTON}
                  >
                    <span
                      className={`pc:shadow-2xl pc:ring-offset-4 pc:ring-offset-bg pc:shadow-black/60 pc:group-hover:ring-accent pc:group-focus-visible:ring-accent pc:group-focus-visible:scale-105 pc:group-hover:shadow-[0_0_70px_-6px_rgb(245_181_68/0.45)] relative block rounded-full ring-4 transition-[transform,box-shadow] duration-300 ease-[cubic-bezier(.22,1,.36,1)] group-hover:scale-105 group-hover:ring-white ${
                        v.id === active?.id && !managing
                          ? 'ring-accent pc:ring-white/25'
                          : 'ring-transparent'
                      }`}
                    >
                      <ViewerAvatar viewer={v} className={FACE} letters="text-4xl" />
                      {managing && (
                        <span className="absolute right-0 bottom-0 grid size-10 place-items-center rounded-full bg-white text-black shadow-lg shadow-black/50 transition-transform duration-200 group-hover:scale-110">
                          <Pencil />
                        </span>
                      )}
                    </span>
                    <span className={NAME}>{v.name}</span>
                  </button>
                </li>
              ))}
              {viewers.length < MAX_VIEWERS && (
                <li>
                  <button type="button" onClick={() => setEditing('new')} className={FACE_BUTTON}>
                    <span
                      className={`${FACE} pc:border-2 pc:border-dashed pc:border-white/25 pc:bg-white/[0.04] pc:group-hover:border-accent pc:group-hover:bg-accent/15 pc:group-hover:text-accent grid place-items-center rounded-full bg-white/[0.07] text-white/60 transition-[background-color,color,transform,border-color] duration-300 group-hover:scale-105 group-hover:bg-white group-hover:text-black`}
                    >
                      <Icon name="plus" className="size-12" />
                    </span>
                    <span className={NAME}>{t('viewers.addShort')}</span>
                  </button>
                </li>
              )}
            </ul>

            <div className="flex flex-col items-center gap-4">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setManaging((m) => !m)}
                  className={`flex h-12 items-center gap-2.5 rounded-full px-7 font-semibold transition-colors ${
                    managing
                      ? 'bg-white text-black hover:bg-white/90'
                      : 'bg-white/10 text-white/80 hover:bg-white/20 hover:text-white'
                  }`}
                >
                  {!managing && !onPhone && <Pencil />}
                  {t(managing ? 'viewers.done' : 'viewers.manage')}
                </button>
                {onClose && onPhone && (
                  <Button variant="ghost" onClick={onClose}>
                    {t('common.close')}
                  </Button>
                )}
              </div>
              {managing && viewers.length >= MAX_VIEWERS && (
                <p className="text-muted text-sm">{t('viewers.limit')}</p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** Creating a viewer, or changing one: picture, name and, for an existing one, deleting it. */
function Editor({ viewer, onDone }: { viewer: Viewer | null; onDone: () => void }) {
  const { t } = useI18n();
  const { user } = useAuth();
  const { viewers } = useViewers();
  const { create, rename, remove, setAvatar } = useViewerMutations();
  const saved = readViewerAvatars(user?.user_metadata);
  const before = viewer ? (saved[viewer.id] ?? null) : null;
  const [name, setName] = useState(viewer?.name ?? '');
  // A new viewer starts with a picture nobody in the account has.
  const [avatar, setAvatarChoice] = useState<AvatarId | null>(() =>
    viewer
      ? before
      : (AVATAR_IDS.find((id) => !viewers.some((v) => saved[v.id] === id)) ?? AVATAR_IDS[0]!),
  );
  const [sure, setSure] = useState(false);
  const busy = create.isPending || rename.isPending || remove.isPending || setAvatar.isPending;
  const value = name.trim();

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!value || busy) return;
    try {
      const id = viewer?.id ?? (await create.mutateAsync(value)).id;
      if (viewer && value !== viewer.name) await rename.mutateAsync({ id, name: value });
      if (avatar !== before) {
        const existing = [...viewers.map((v) => v.id), id];
        // The viewer is saved by now: a picture that fails must not offer to create it again.
        await setAvatar.mutateAsync({ id, avatar, existing }).catch(() => {
          toast.error(t('viewers.error'));
        });
      }
      onDone();
    } catch {
      toast.error(t('viewers.error'));
    }
  };

  const del = () => {
    if (!viewer) return;
    remove.mutate(viewer.id, {
      onSuccess: onDone,
      onError: () => toast.error(t('viewers.error')),
    });
  };

  return (
    <form
      onSubmit={(e) => void submit(e)}
      onKeyDown={(e) => e.key === 'Escape' && !busy && onDone()}
      className="bg-surface/95 w-full max-w-2xl animate-[cp-rise_.35s_cubic-bezier(.22,1,.36,1)] rounded-3xl p-6 shadow-2xl ring-1 shadow-black/60 ring-white/10 sm:p-8"
    >
      <h1 className="text-2xl font-bold tracking-tight">
        {t(viewer ? 'viewers.edit' : 'viewers.add')}
      </h1>

      <div className="mt-6 flex flex-col items-center gap-6 sm:flex-row">
        {avatar ? (
          <AvatarArt id={avatar} className="size-28" />
        ) : (
          <Avatar name={value || '?'} size="xl" className="size-28!" />
        )}
        <label className="flex w-full min-w-0 flex-1 flex-col gap-2">
          <span className="text-muted text-sm font-medium">{t('viewers.name')}</span>
          <input
            autoFocus
            value={name}
            maxLength={24}
            autoComplete="off"
            onChange={(e) => setName(e.target.value)}
            className="h-12 w-full rounded-xl bg-white/[0.07] px-4 text-lg font-semibold ring-1 ring-white/10 transition-shadow focus:ring-2 focus:ring-white/60 focus:outline-none"
          />
        </label>
      </div>

      <p className="text-muted mt-7 mb-4 text-sm font-medium">{t('viewers.avatar')}</p>
      <AvatarChoices
        value={avatar}
        onPick={setAvatarChoice}
        before={
          <button
            type="button"
            aria-pressed={avatar === null}
            aria-label={t('viewers.initials')}
            title={t('viewers.initials')}
            onClick={() => setAvatarChoice(null)}
            className={choiceClass(avatar === null)}
          >
            <Avatar name={value || '?'} className="size-16! text-xl!" />
          </button>
        }
      />

      {sure && viewer ? (
        <div className="mt-8 flex animate-[cp-appear_.2s_ease-out] flex-col gap-4 rounded-2xl bg-red-500/10 p-4 ring-1 ring-red-400/25 sm:flex-row sm:items-center">
          <p className="flex-1 text-sm">{t('viewers.deleteConfirm', { name: viewer.name })}</p>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setSure(false)} disabled={busy}>
              {t('viewers.cancel')}
            </Button>
            <button
              type="button"
              onClick={del}
              disabled={busy}
              className="min-h-11 rounded-full bg-red-500 px-5 text-sm font-bold text-white transition-colors hover:bg-red-400 disabled:opacity-60"
            >
              {t('viewers.delete')}
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-8 flex flex-wrap items-center justify-end gap-2">
          {viewer && viewers.length > 1 && (
            <button
              type="button"
              onClick={() => setSure(true)}
              disabled={busy}
              className="mr-auto min-h-11 rounded-full px-4 text-sm font-semibold text-red-300 transition-colors hover:bg-red-500/10"
            >
              {t('viewers.deleteProfile')}
            </button>
          )}
          <Button variant="ghost" className="rounded-full! px-5" onClick={onDone} disabled={busy}>
            {t('viewers.cancel')}
          </Button>
          <Button
            type="submit"
            className="rounded-full! px-7"
            disabled={!value}
            loading={create.isPending || rename.isPending || setAvatar.isPending}
          >
            {t('viewers.save')}
          </Button>
        </div>
      )}
    </form>
  );
}

const Pencil = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden className="size-5">
    <path d="M3 17.25V21h3.75L17.8 9.94l-3.75-3.75L3 17.25ZM20.7 7.04a1 1 0 0 0 0-1.410l-2.330-2.330a1 1 0 0 0-1.410 0l-1.830 1.830 3.750 3.750 1.820-1.840Z" />
  </svg>
);
