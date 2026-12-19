-- Banned users: no access, hidden from members, reversible by an admin.

drop policy "profiles: read own, members read approved, admins read all" on public.profiles;
create policy "profiles: read own, members read approved, admins read all"
  on public.profiles for select to authenticated
  using (
    id = (select auth.uid())
    or (role not in ('pending', 'banned') and (select public.is_member()))
    or (select public.is_admin())
  );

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
      case p.role when 'pending' then 0 when 'owner' then 1 when 'admin' then 2
                  when 'member' then 3 else 4 end,
      p.created_at;
end;
$$;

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
    'members',         (select count(*) from public.profiles where role in ('owner', 'admin', 'member')),
    'pending',         (select count(*) from public.profiles where role = 'pending'),
    'banned',          (select count(*) from public.profiles where role = 'banned'),
    'watchlist',       (select count(*) from public.watchlist),
    'watched',         (select count(*) from public.watch_history),
    'recommendations', (select count(*) from public.recommendations)
  );
end;
$$;
-- admin_set_role needs no change: it already accepts any non-owner role.
