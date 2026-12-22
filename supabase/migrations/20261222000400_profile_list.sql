-- The list of participants moves from the site's code to the database: name, icon and place in every list.
-- The site before this migration reads only id and email, so it keeps working.
alter table public.profiles
  add column name text,
  add column icon text,
  add column position integer,
  add column created_at timestamptz not null default now();

-- Real names, icons and places are data of a particular game and are filled in separately.
-- Until then a player is shown by id. The master is a role of the site, not of a game.
update public.profiles as profile
set
  name = case when profile.id = 'master' then 'Мастер' else profile.id end,
  icon = case when profile.id = 'master' then 'skull' end,
  position = place.position
from (
  select id, (row_number() over (order by id <> 'master', id) - 1)::integer as position
  from public.profiles
) as place
where place.id = profile.id;

alter table public.profiles
  alter column name set not null,
  alter column position set not null,
  add constraint profiles_name_check check (name = btrim(name) and char_length(name) between 1 and 10),
  -- A key of the icon set in src/lib/ui/profile-icons.ts; null or an unknown key is shown as the fallback icon
  add constraint profiles_icon_check check (icon ~ '^[a-z][a-z0-9-]{0,31}$'),
  add constraint profiles_position_check check (position >= 0),
  -- Deferrable: one update can shift several players
  add constraint profiles_position_key unique (position) deferrable initially immediate;

-- Names differ regardless of letter case and of «е» and «ё»
create unique index profiles_name_key on public.profiles (replace(lower(name), 'ё', 'е'));

-- The fixed list of ids becomes a format, so that players can be added without a migration
alter table public.profiles
  drop constraint profiles_id_check,
  add constraint profiles_id_check check (id ~ '^[a-z][a-z0-9_]{0,31}$');

grant select (name, icon, position) on public.profiles to anon, authenticated;
