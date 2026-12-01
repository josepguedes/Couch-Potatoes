-- Site themes: seasonal looks (Christmas…) that admins switch on and off from the back
-- office, for everyone at once. One row per theme. Everybody may read them (the sign-in
-- page is themed too, before anyone is signed in); only admins change them.

create table public.site_themes (
  id         text primary key check (id ~ '^[a-z0-9-]{1,40}$'),
  -- auto: follows the theme's own calendar; on / off: forced either way.
  mode       text not null default 'auto' check (mode in ('auto', 'on', 'off')),
  snow       boolean not null default true,
  updated_at timestamptz not null default now()
);

create trigger site_themes_set_updated_at
  before update on public.site_themes
  for each row execute function public.set_updated_at();

insert into public.site_themes (id) values ('christmas');

alter table public.site_themes enable row level security;

create policy "site_themes: everyone reads"
  on public.site_themes for select to anon, authenticated
  using (true);

create policy "site_themes: admins update"
  on public.site_themes for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

-- No insert / delete policies: the set of themes is defined by migrations.
grant usage on schema public to anon;
grant select on public.site_themes to anon, authenticated;
grant update (mode, snow) on public.site_themes to authenticated;
