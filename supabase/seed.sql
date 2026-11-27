-- Local development seed (runs on `supabase db reset`).
-- Creates two demo family members. Password for both: couchpotato
-- Never run this against production.

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change, email_change_token_new
)
values
  ('00000000-0000-0000-0000-000000000000', '11111111-1111-1111-1111-111111111111',
   'authenticated', 'authenticated', 'mum@example.com', extensions.crypt('couchpotato', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{"display_name":"Mum"}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222',
   'authenticated', 'authenticated', 'kid@example.com', extensions.crypt('couchpotato', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{"display_name":"Kid"}', now(), now(), '', '', '', '');

insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), id, id::text,
       jsonb_build_object('sub', id::text, 'email', email), 'email', now(), now(), now()
from auth.users
where id in ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222');

-- Sample data (TMDB ids: 603 = The Matrix, 1396 = Breaking Bad, 37854 = One Piece)
insert into public.watchlist (user_id, tmdb_id, media_type) values
  ('11111111-1111-1111-1111-111111111111', 1396, 'tv'),
  ('22222222-2222-2222-2222-222222222222', 37854, 'tv');

insert into public.watch_history (user_id, tmdb_id, media_type, rating) values
  ('11111111-1111-1111-1111-111111111111', 603, 'movie', 9);

insert into public.recommendations (from_user, to_user, tmdb_id, media_type, note) values
  ('11111111-1111-1111-1111-111111111111', null, 603, 'movie', 'Family movie night?');

-- Roles: the first account becomes owner automatically; approve the second.
update public.profiles set role = 'member' where id = '22222222-2222-2222-2222-222222222222';
