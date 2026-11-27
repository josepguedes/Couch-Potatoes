-- Couch Potatoes — initial schema
-- Titles are stored only as (tmdb_id, media_type). Names, posters, etc. always come
-- from TMDB so nothing goes stale. "Family" = any authenticated user.

-- ───────────────────────────────────────────────────────────────────────────────
-- Types
-- ───────────────────────────────────────────────────────────────────────────────
create type public.media_type as enum ('movie', 'tv');

-- ───────────────────────────────────────────────────────────────────────────────
-- Helpers
-- ───────────────────────────────────────────────────────────────────────────────
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ───────────────────────────────────────────────────────────────────────────────
-- profiles: one row per auth user, created automatically on sign-up
-- ───────────────────────────────────────────────────────────────────────────────
create table public.profiles (
  id                 uuid primary key references auth.users (id) on delete cascade,
  display_name       text not null check (char_length(display_name) between 1 and 40),
  avatar_url         text check (avatar_url is null or char_length(avatar_url) <= 500),
  preferred_language text not null default 'en' check (preferred_language in ('en', 'pt')),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    left(
      coalesce(
        nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
        split_part(new.email, '@', 1),
        'Couch Potato'
      ),
      40
    )
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ───────────────────────────────────────────────────────────────────────────────
-- watchlist
-- ───────────────────────────────────────────────────────────────────────────────
create table public.watchlist (
  id         bigint generated always as identity primary key,
  user_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  tmdb_id    integer not null check (tmdb_id > 0),
  media_type public.media_type not null,
  added_at   timestamptz not null default now(),
  unique (user_id, tmdb_id, media_type)
);

create index watchlist_user_added_idx on public.watchlist (user_id, added_at desc);

-- ───────────────────────────────────────────────────────────────────────────────
-- watch_history
--   movie:         season & episode null
--   whole series:  season & episode null
--   episode:       season & episode set
-- Re-marking the same item updates watched_at (upsert on the unique key).
-- ───────────────────────────────────────────────────────────────────────────────
create table public.watch_history (
  id         bigint generated always as identity primary key,
  user_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  tmdb_id    integer not null check (tmdb_id > 0),
  media_type public.media_type not null,
  season     integer check (season >= 0),
  episode    integer check (episode >= 0),
  rating     smallint check (rating between 1 and 10),
  watched_at timestamptz not null default now(),
  constraint watch_history_episode_shape check (
    (media_type = 'movie' and season is null and episode is null)
    or (media_type = 'tv' and (season is null) = (episode is null))
  ),
  constraint watch_history_unique unique nulls not distinct (user_id, tmdb_id, media_type, season, episode)
);

create index watch_history_user_watched_idx on public.watch_history (user_id, watched_at desc);

-- ───────────────────────────────────────────────────────────────────────────────
-- recommendations: to_user null = for the whole family
-- ───────────────────────────────────────────────────────────────────────────────
create table public.recommendations (
  id         bigint generated always as identity primary key,
  from_user  uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  to_user    uuid references public.profiles (id) on delete cascade,
  tmdb_id    integer not null check (tmdb_id > 0),
  media_type public.media_type not null,
  note       text check (note is null or char_length(note) <= 280),
  created_at timestamptz not null default now(),
  constraint recommendations_not_self check (to_user is null or to_user <> from_user)
);

create index recommendations_to_user_idx on public.recommendations (to_user, created_at desc);
create index recommendations_from_user_idx on public.recommendations (from_user, created_at desc);

-- ───────────────────────────────────────────────────────────────────────────────
-- Row Level Security
-- (select auth.uid()) is used instead of auth.uid() so Postgres evaluates it once
-- per statement rather than once per row.
-- ───────────────────────────────────────────────────────────────────────────────
alter table public.profiles        enable row level security;
alter table public.watchlist       enable row level security;
alter table public.watch_history   enable row level security;
alter table public.recommendations enable row level security;

-- profiles: family reads all; you update only your own. Inserts happen via trigger.
create policy "profiles: family can read"
  on public.profiles for select to authenticated
  using (true);

create policy "profiles: update own"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- watchlist: family reads all; you write only your own.
create policy "watchlist: family can read"
  on public.watchlist for select to authenticated
  using (true);

create policy "watchlist: insert own"
  on public.watchlist for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "watchlist: delete own"
  on public.watchlist for delete to authenticated
  using (user_id = (select auth.uid()));

-- watch_history: family reads all; you write only your own.
create policy "watch_history: family can read"
  on public.watch_history for select to authenticated
  using (true);

create policy "watch_history: insert own"
  on public.watch_history for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "watch_history: update own"
  on public.watch_history for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "watch_history: delete own"
  on public.watch_history for delete to authenticated
  using (user_id = (select auth.uid()));

-- recommendations: visible to sender, recipient, or everyone if to_user is null.
create policy "recommendations: read relevant"
  on public.recommendations for select to authenticated
  using (
    to_user is null
    or to_user = (select auth.uid())
    or from_user = (select auth.uid())
  );

create policy "recommendations: send as self"
  on public.recommendations for insert to authenticated
  with check (from_user = (select auth.uid()));

-- Sender can retract; a direct recipient can dismiss.
create policy "recommendations: sender or recipient can delete"
  on public.recommendations for delete to authenticated
  using (from_user = (select auth.uid()) or to_user = (select auth.uid()));

-- Anonymous visitors get nothing.
revoke all on public.profiles, public.watchlist, public.watch_history, public.recommendations from anon;

-- ───────────────────────────────────────────────────────────────────────────────
-- Storage: avatars bucket
-- Public read (plain <img> URLs, CDN-cacheable). Writes limited to your own folder:
--   avatars/{user_id}/avatar.webp
-- ───────────────────────────────────────────────────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/png', 'image/jpeg', 'image/webp', 'image/gif'])
on conflict (id) do nothing;

-- Needed for upsert (replacing your avatar); public URLs work without it.
create policy "avatars: family can read"
  on storage.objects for select to authenticated
  using (bucket_id = 'avatars');

create policy "avatars: upload to own folder"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "avatars: update own"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "avatars: delete own"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
