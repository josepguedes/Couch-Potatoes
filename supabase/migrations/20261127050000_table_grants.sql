-- Explicit table privileges. Newer Supabase projects no longer grant the API
-- roles access to new tables automatically; RLS policies only filter rows the
-- role can already reach, so without these every request gets 403 (42501).
-- Grants are the minimum each table needs; RLS still decides which rows.

grant usage on schema public to authenticated;

grant select                         on public.profiles        to authenticated;
grant update (display_name, avatar_url, preferred_language)
                                     on public.profiles        to authenticated;
grant select, insert, delete         on public.watchlist       to authenticated;
grant select, insert, update, delete on public.watch_history   to authenticated;
grant select, insert, delete         on public.recommendations to authenticated;

-- anon (not signed in) gets nothing.
revoke all on public.profiles, public.watchlist, public.watch_history, public.recommendations from anon;
