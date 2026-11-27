-- Let sign-up pass the chosen UI language (en | pt) through user metadata.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  lang text := new.raw_user_meta_data ->> 'preferred_language';
begin
  insert into public.profiles (id, display_name, preferred_language)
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
    case when lang in ('en', 'pt') then lang else 'en' end
  );
  return new;
end;
$$;
