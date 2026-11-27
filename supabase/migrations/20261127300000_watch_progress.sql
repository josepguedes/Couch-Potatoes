-- Continue watching: one row per user + title with where they stopped.
-- Series keep the episode being watched; finishing one moves the row to the next.

create table public.watch_progress (
  user_id          uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  tmdb_id          integer not null check (tmdb_id > 0),
  media_type       public.media_type not null,
  season           integer check (season >= 0),
  episode          integer check (episode >= 0),
  position_seconds integer not null default 0 check (position_seconds >= 0),
  duration_seconds integer not null default 0 check (duration_seconds >= 0),
  updated_at       timestamptz not null default now(),
  primary key (user_id, tmdb_id, media_type),
  constraint watch_progress_episode_shape check (
    (media_type = 'movie' and season is null and episode is null)
    or (media_type = 'tv' and season is not null and episode is not null)
  )
);

create index watch_progress_user_updated_idx on public.watch_progress (user_id, updated_at desc);

create trigger watch_progress_set_updated_at
  before update on public.watch_progress
  for each row execute function public.set_updated_at();

alter table public.watch_progress enable row level security;

-- Private to each person.
create policy "watch_progress: read own"
  on public.watch_progress for select to authenticated
  using (user_id = (select auth.uid()));

create policy "watch_progress: members insert own"
  on public.watch_progress for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.is_member()));

create policy "watch_progress: update own"
  on public.watch_progress for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "watch_progress: delete own"
  on public.watch_progress for delete to authenticated
  using (user_id = (select auth.uid()));

grant select, insert, update, delete on public.watch_progress to authenticated;
revoke all on public.watch_progress from anon;
