-- Roles + approval flow + back-office functions.
--   owner   : exactly one; full control; cannot be removed or demoted
--   admin   : back office: approve/remove members
--   member  : normal family user
--   pending : signed up, waiting for approval; sees nothing but their own profile

create type public.app_role as enum ('owner', 'admin', 'member', 'pending');

alter table public.profiles add column role public.app_role not null default 'pending';

-- Existing accounts predate approvals: make them members, and the earliest one the owner.
update public.profiles set role = 'member';
update public.profiles set role = 'owner'
where id = (select id from public.profiles order by created_at limit 1);

create unique index profiles_single_owner on public.profiles (role) where role = 'owner';
create index profiles_role_idx on public.profiles (role);

-- ───────────────────────────────────────────────────────────────────────────────
-- Role helpers. SECURITY DEFINER so policies on profiles can call them without
-- recursing into profiles' own RLS.
-- ───────────────────────────────────────────────────────────────────────────────
create or replace function public.my_role()
returns public.app_role
language sql
stable
security definer
set search_path = ''
as $$
  select role from public.profiles where id = (select auth.uid());
$$;

create or replace function public.is_member()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.my_role() in ('owner', 'admin', 'member'), false);
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.my_role() in ('owner', 'admin'), false);
$$;

revoke execute on function public.my_role(), public.is_member(), public.is_admin() from public, anon;
grant execute on function public.my_role(), public.is_member(), public.is_admin() to authenticated;

-- ───────────────────────────────────────────────────────────────────────────────
-- New users: pending, except the very first account on a fresh install (owner).
-- ───────────────────────────────────────────────────────────────────────────────
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  lang text := new.raw_user_meta_data ->> 'preferred_language';
begin
  insert into public.profiles (id, display_name, preferred_language, role)
  values (
    new.id,
    left(
      coalesce(
        nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
        split_part(new.email, '@', 1),
        'Couch Potato'
      ),
      40
    ),
    case when lang in ('en', 'pt') then lang else 'en' end,
    case
      when exists (select 1 from public.profiles where role = 'owner') then 'pending'
      else 'owner'
    end::public.app_role
  );
  return new;
end;
$$;

-- ───────────────────────────────────────────────────────────────────────────────
-- Users may edit only these columns of their own profile (never `role`).
-- ───────────────────────────────────────────────────────────────────────────────
revoke update on public.profiles from authenticated;
grant update (display_name, avatar_url, preferred_language) on public.profiles to authenticated;

-- ───────────────────────────────────────────────────────────────────────────────
-- RLS: replace "any signed-in user" with "approved member".
-- ───────────────────────────────────────────────────────────────────────────────
drop policy "profiles: family can read" on public.profiles;
create policy "profiles: read own, members read approved, admins read all"
  on public.profiles for select to authenticated
  using (
    id = (select auth.uid())
    or (role <> 'pending' and (select public.is_member()))
    or (select public.is_admin())
  );

drop policy "watchlist: family can read" on public.watchlist;
create policy "watchlist: members can read"
  on public.watchlist for select to authenticated
  using ((select public.is_member()));

drop policy "watchlist: insert own" on public.watchlist;
create policy "watchlist: members insert own"
  on public.watchlist for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.is_member()));

drop policy "watch_history: family can read" on public.watch_history;
create policy "watch_history: members can read"
  on public.watch_history for select to authenticated
  using ((select public.is_member()));

drop policy "watch_history: insert own" on public.watch_history;
create policy "watch_history: members insert own"
  on public.watch_history for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.is_member()));

drop policy "recommendations: read relevant" on public.recommendations;
create policy "recommendations: members read relevant"
  on public.recommendations for select to authenticated
  using (
    (select public.is_member())
    and (to_user is null or to_user = (select auth.uid()) or from_user = (select auth.uid()))
  );

drop policy "recommendations: send as self" on public.recommendations;
create policy "recommendations: members send as self"
  on public.recommendations for insert to authenticated
  with check (from_user = (select auth.uid()) and (select public.is_member()));

-- Admins can delete any avatar (used when removing a user).
create policy "avatars: admins can delete"
  on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (select public.is_admin()));

-- ───────────────────────────────────────────────────────────────────────────────
-- Back-office functions (all check the caller's role themselves).
-- ───────────────────────────────────────────────────────────────────────────────

-- Everyone, incl. pending, with email + last sign-in (from auth.users).
create or replace function public.admin_list_users()
returns table (
  id uuid,
  display_name text,
  avatar_url text,
  role public.app_role,
  email text,
  created_at timestamptz,
  last_sign_in_at timestamptz,
  email_confirmed boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Only admins can do this' using errcode = '42501';
  end if;

  return query
    select p.id, p.display_name, p.avatar_url, p.role, u.email::text, p.created_at,
           u.last_sign_in_at, u.email_confirmed_at is not null
    from public.profiles p
    join auth.users u on u.id = p.id
    order by
      case p.role when 'pending' then 0 when 'owner' then 1 when 'admin' then 2 else 3 end,
      p.created_at;
end;
$$;

-- Change someone's role.
--   admins: pending ⇄ member
--   owner : additionally member ⇄ admin
--   nobody: changes the owner, makes a new owner, or changes their own role
create or replace function public.admin_set_role(target uuid, new_role public.app_role)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_role public.app_role := public.my_role();
  target_role public.app_role;
begin
  if caller_role not in ('owner', 'admin') or caller_role is null then
    raise exception 'Only admins can do this' using errcode = '42501';
  end if;
  if target = (select auth.uid()) then
    raise exception 'You cannot change your own role' using errcode = '42501';
  end if;

  select role into target_role from public.profiles where id = target;
  if target_role is null then
    raise exception 'User not found' using errcode = 'P0002';
  end if;
  if target_role = 'owner' or new_role = 'owner' then
    raise exception 'The owner role cannot be changed here' using errcode = '42501';
  end if;
  if caller_role <> 'owner' and (target_role = 'admin' or new_role = 'admin') then
    raise exception 'Only the owner can manage admins' using errcode = '42501';
  end if;

  update public.profiles set role = new_role where id = target;
end;
$$;

-- Delete an account entirely (cascades to profile, watchlist, history, recommendations).
-- Avatar files are removed by the client via Storage first.
create or replace function public.admin_remove_user(target uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_role public.app_role := public.my_role();
  target_role public.app_role;
begin
  if caller_role not in ('owner', 'admin') or caller_role is null then
    raise exception 'Only admins can do this' using errcode = '42501';
  end if;
  if target = (select auth.uid()) then
    raise exception 'You cannot remove yourself' using errcode = '42501';
  end if;

  select role into target_role from public.profiles where id = target;
  if target_role is null then
    raise exception 'User not found' using errcode = 'P0002';
  end if;
  if target_role = 'owner' then
    raise exception 'The owner cannot be removed' using errcode = '42501';
  end if;
  if target_role = 'admin' and caller_role <> 'owner' then
    raise exception 'Only the owner can remove admins' using errcode = '42501';
  end if;

  delete from auth.users where id = target;
end;
$$;

-- Simple numbers for the back-office dashboard.
create or replace function public.admin_stats()
returns json
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Only admins can do this' using errcode = '42501';
  end if;

  return json_build_object(
    'members',         (select count(*) from public.profiles where role <> 'pending'),
    'pending',         (select count(*) from public.profiles where role = 'pending'),
    'watchlist',       (select count(*) from public.watchlist),
    'watched',         (select count(*) from public.watch_history),
    'recommendations', (select count(*) from public.recommendations)
  );
end;
$$;

revoke execute on function
  public.admin_list_users(),
  public.admin_set_role(uuid, public.app_role),
  public.admin_remove_user(uuid),
  public.admin_stats()
from public, anon;

grant execute on function
  public.admin_list_users(),
  public.admin_set_role(uuid, public.app_role),
  public.admin_remove_user(uuid),
  public.admin_stats()
to authenticated;
