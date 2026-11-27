-- Addons: Stremio-style manifests installed by admins for the whole family.
-- The browser fetches and validates the manifest; we store the useful fields plus
-- the raw manifest so nothing is lost if the app later needs more of it.

create table public.addons (
  id           uuid primary key default gen_random_uuid(),
  manifest_url text not null unique
                 check (manifest_url ~ '^https?://' and char_length(manifest_url) <= 2000),
  addon_id     text not null check (char_length(addon_id) between 1 and 200),
  name         text not null check (char_length(name) between 1 and 100),
  version      text not null check (char_length(version) between 1 and 50),
  description  text check (description is null or char_length(description) <= 2000),
  logo         text check (logo is null or (logo ~ '^https?://' and char_length(logo) <= 2000)),
  types        text[] not null default '{}',
  resources    text[] not null default '{}',
  catalogs     jsonb not null default '[]'::jsonb check (jsonb_typeof(catalogs) = 'array'),
  manifest     jsonb not null check (jsonb_typeof(manifest) = 'object'),
  enabled      boolean not null default true,
  position     integer not null default 0,
  added_by     uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index addons_position_idx on public.addons (position, created_at);

create trigger addons_set_updated_at
  before update on public.addons
  for each row execute function public.set_updated_at();

-- ───────────────────────────────────────────────────────────────────────────────
-- RLS: members read enabled addons; admins read and manage all of them.
-- ───────────────────────────────────────────────────────────────────────────────
alter table public.addons enable row level security;

create policy "addons: members read enabled, admins read all"
  on public.addons for select to authenticated
  using (
    (enabled and (select public.is_member()))
    or (select public.is_admin())
  );

create policy "addons: admins insert"
  on public.addons for insert to authenticated
  with check ((select public.is_admin()));

create policy "addons: admins update"
  on public.addons for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "addons: admins delete"
  on public.addons for delete to authenticated
  using ((select public.is_admin()));

grant select, insert, update, delete on public.addons to authenticated;
revoke all on public.addons from anon;

-- ───────────────────────────────────────────────────────────────────────────────
-- Reorder in one statement: position = index in the given array.
-- ───────────────────────────────────────────────────────────────────────────────
create or replace function public.admin_reorder_addons(ids uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Only admins can do this' using errcode = '42501';
  end if;

  update public.addons a
  set position = o.ord
  from unnest(ids) with ordinality as o(id, ord)
  where a.id = o.id;
end;
$$;

revoke execute on function public.admin_reorder_addons(uuid[]) from public, anon;
grant execute on function public.admin_reorder_addons(uuid[]) to authenticated;
