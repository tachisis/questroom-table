-- The master adds, changes, removes and returns players on the site (docs/players.md).
-- Everything about profiles is here. Users and passwords belong to Auth and are handled by the Edge Function
-- manage-players, which calls these functions with the session of the master.

-- ---------- the player's own icon ----------

alter table public.profiles
  add column icon_svg text,
  -- The form checks that the file is an SVG; this is for a request past the form. The text is never put into markup.
  add constraint profiles_icon_svg_check check (octet_length(icon_svg) <= 10240 and icon_svg ~ '^<svg[[:space:]/>]'),
  add constraint profiles_one_icon_check check (icon is null or icon_svg is null);
grant select (icon_svg) on public.profiles to anon, authenticated;

-- ---------- signals ----------

-- As before, but contacts in the phones and the catalog hear about new players, names and places too, not only
-- about the removal: the server puts these lists together
create or replace function public.refresh_profile_list() returns trigger language plpgsql security definer
set search_path = pg_catalog, public as $$
begin
  update public.profile_list_refresh set revision = gen_random_uuid() where id = 1;
  perform public.signal_phone(array(select recipient from public.phone_refresh));
  update public.character_refresh set revision = gen_random_uuid() where true;
  return null;
end;
$$;
drop trigger profiles_refresh_list on public.profiles;
create trigger profiles_refresh_list
after insert or delete or update of name, icon, icon_svg, position, archived_at on public.profiles
for each statement execute function public.refresh_profile_list();

create or replace function public.apply_profile_archiving() returns trigger language plpgsql security definer
set search_path = pg_catalog, public as $$
begin
  if new.archived_at is not null then
    delete from public.roll_requests where profile_id = new.id;
  end if;
  return null;
end;
$$;

-- ---------- helpers, closed to everyone ----------

-- One change of the list at a time: the limit, the icons and the places depend on all the players.
-- Refusals are told apart by the message, which the site turns into its own text.
create function public.lock_player_list() returns void language plpgsql security definer
set search_path = pg_catalog, public as $$
begin
  if not public.is_master() then
    raise exception 'Only the master manages players' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtext('questroom.players'));
end;
$$;

create function public.check_player_seat() returns void language plpgsql stable security definer
set search_path = pg_catalog, public as $$
begin
  if (select count(*) from public.profiles where id <> 'master' and archived_at is null) >= 8 then
    raise exception 'PLAYERS_FULL';
  end if;
end;
$$;

create function public.check_player_form(p_id text, p_name text, p_icon text, p_icon_svg text) returns void
language plpgsql stable security definer
set search_path = pg_catalog, public as $$
declare
  v_name text := replace(lower(p_name), 'ё', 'е');
  v_archived boolean;
begin
  if v_name in ('мастер', 'аноним') then raise exception 'PLAYER_NAME_TAKEN'; end if;
  select archived_at is not null into v_archived from public.profiles
    where id <> p_id and replace(lower(name), 'ё', 'е') = v_name;
  if v_archived then raise exception 'PLAYER_NAME_REMOVED'; end if;
  if not v_archived then raise exception 'PLAYER_NAME_TAKEN'; end if;
  if num_nonnulls(p_icon, p_icon_svg) <> 1 then
    raise exception 'A player has one icon' using errcode = '22023';
  end if;
  if exists (select from public.profiles where id <> p_id and archived_at is null and icon = p_icon) then
    raise exception 'PLAYER_ICON_TAKEN';
  end if;
end;
$$;

-- Puts a player right after another one. '' is the beginning; anyone who is not at the table is the end:
-- the other player may have been removed from another window.
create function public.place_player(p_id text, p_after text) returns void language plpgsql security definer
set search_path = pg_catalog, public as $$
begin
  with places as (
    select id, (row_number() over (order by id <> 'master', place, id = p_id) - 1)::integer as position
    from (
      select id, case
        when id <> p_id then position
        when p_after = '' then -1
        else coalesce(
          (select position from public.profiles where id = p_after and id not in ('master', p_id) and archived_at is null),
          (select max(position) from public.profiles where id <> p_id)
        )
      end as place
      from public.profiles
    ) as wanted
  )
  update public.profiles as p set position = places.position
  from places where places.id = p.id and places.position <> p.position;
end;
$$;

-- An access token lives up to an hour more, but it cannot be renewed, and the site checks the session at the signal
create function public.drop_player_sessions(p_id text) returns void language plpgsql security definer
set search_path = pg_catalog, public as $$
begin
  delete from auth.sessions where user_id = (select auth_user_id from public.profiles where id = p_id and id <> 'master');
end;
$$;

revoke all on function public.lock_player_list(), public.check_player_seat(),
  public.check_player_form(text, text, text, text), public.place_player(text, text),
  public.drop_player_sessions(text) from public, anon, authenticated;

-- ---------- what the master does ----------

-- The Auth user with the login <id>@questroom.local exists by now
create function public.create_player(p_id text, p_name text, p_after text, p_icon text, p_icon_svg text)
returns void language plpgsql security definer
set search_path = pg_catalog, public as $$
declare
  v_email text := p_id || '@questroom.local';
  v_user uuid;
begin
  perform public.lock_player_list();
  if p_id is null or p_id !~ '^player_[a-z0-9]{12}$' then
    raise exception 'Unexpected player id' using errcode = '22023';
  end if;
  perform public.check_player_seat();
  perform public.check_player_form(p_id, p_name, p_icon, p_icon_svg);
  select id into v_user from auth.users where email = v_email;
  if v_user is null then raise exception 'The player has no Auth user' using errcode = '22023'; end if;
  insert into public.profiles (id, name, email, auth_user_id, icon, icon_svg, position)
    values (p_id, p_name, v_email, v_user, p_icon, p_icon_svg, (select max(position) + 1 from public.profiles));
  perform public.place_player(p_id, p_after);
  insert into public.character_refresh (recipient) values (p_id);
  insert into public.phone_refresh (recipient) values (p_id);
  -- No full name yet: until it is filled in, the character goes by the name of the player, kept as the alias
  insert into public.characters (profile_id, name) values (p_id, '');
  update public.character_dossiers set alias = p_name where profile_id = p_id;
end;
$$;

create function public.update_player(p_id text, p_name text, p_after text, p_icon text, p_icon_svg text)
returns void language plpgsql security definer
set search_path = pg_catalog, public as $$
declare
  v_old_name text;
begin
  perform public.lock_player_list();
  select name into v_old_name from public.profiles where id = p_id and id <> 'master' and archived_at is null;
  if not found then raise exception 'PLAYER_NOT_FOUND'; end if;
  perform public.check_player_form(p_id, p_name, p_icon, p_icon_svg);
  -- A character without a full name goes by the name of the player, unless the master has given an alias
  update public.character_dossiers set alias = p_name
    where profile_id = p_id and alias = v_old_name
      and exists (select from public.characters where profile_id = p_id and name = '');
  update public.profiles set name = p_name, icon = p_icon, icon_svg = p_icon_svg where id = p_id;
  perform public.place_player(p_id, p_after);
end;
$$;

-- May be repeated: the Edge Function does so when the block in Auth has failed
create function public.archive_player(p_id text) returns void language plpgsql security definer
set search_path = pg_catalog, public as $$
begin
  perform public.lock_player_list();
  if not exists (select from public.profiles where id = p_id and id <> 'master') then
    raise exception 'PLAYER_NOT_FOUND';
  end if;
  update public.profiles set archived_at = now() where id = p_id and archived_at is null;
  perform public.drop_player_sessions(p_id);
end;
$$;

-- p_icons are the keys of the icon set, which is kept in the code of the site. Returns the new icon if the old one
-- has been taken meanwhile, otherwise null.
create function public.restore_player(p_id text, p_icons text[]) returns text language plpgsql security definer
set search_path = pg_catalog, public as $$
declare
  v_player public.profiles;
  v_icon text;
begin
  perform public.lock_player_list();
  select * into v_player from public.profiles where id = p_id and id <> 'master';
  if not found then raise exception 'PLAYER_NOT_FOUND'; end if;
  if v_player.archived_at is null then return null; end if;
  perform public.check_player_seat();
  if exists (select from public.profiles where archived_at is null and icon = v_player.icon) then
    select key into v_icon from unnest(p_icons) with ordinality as icons (key, place)
      where not exists (select from public.profiles where archived_at is null and icon = key)
      order by place limit 1;
    if v_icon is null then raise exception 'PLAYER_ICON_TAKEN'; end if;
  end if;
  update public.profiles set archived_at = null, icon = coalesce(v_icon, icon) where id = p_id;
  perform public.place_player(p_id, null);
  return v_icon;
end;
$$;

-- Whose user in Auth the Edge Function changes. Null for the master, so nothing here reaches the master's account.
create function public.player_auth_user(p_id text) returns uuid language plpgsql stable security definer
set search_path = pg_catalog, public as $$
begin
  if not public.is_master() then
    raise exception 'Only the master manages players' using errcode = '42501';
  end if;
  return (select auth_user_id from public.profiles where id = p_id and id <> 'master');
end;
$$;

-- After a new password. The signal makes the open sites of the player check their session and leave at once.
create function public.end_player_sessions(p_id text) returns void language plpgsql security definer
set search_path = pg_catalog, public as $$
begin
  perform public.lock_player_list();
  perform public.drop_player_sessions(p_id);
  update public.profile_list_refresh set revision = gen_random_uuid() where id = 1;
end;
$$;

revoke all on function public.create_player(text, text, text, text, text),
  public.update_player(text, text, text, text, text), public.archive_player(text),
  public.restore_player(text, text[]), public.player_auth_user(text), public.end_player_sessions(text) from public, anon, authenticated;
grant execute on function public.create_player(text, text, text, text, text),
  public.update_player(text, text, text, text, text), public.archive_player(text),
  public.restore_player(text, text[]), public.player_auth_user(text), public.end_player_sessions(text) to authenticated;

-- ---------- a removed player on the table ----------

-- As before, but not for a removed player: the master may press at the very moment of the removal
create or replace function public.set_player_stat(p_profile_id text, p_stat text, p_value integer, p_reason text default '')
returns void language plpgsql
set search_path = pg_catalog, public as $$
begin
  if p_stat is null or p_stat not in ('sleep', 'hunger', 'physical', 'mental') then
    raise exception 'Unknown stat %', p_stat using errcode = '22023';
  end if;
  if p_value is null or p_value not between 1 and 10 then
    raise exception 'Stat value must be between 1 and 10' using errcode = '22023';
  end if;
  perform public.use_stat_reason(p_reason);
  update public.characters
  set sleep = case when p_stat = 'sleep' then p_value else sleep end,
      hunger = case when p_stat = 'hunger' then p_value else hunger end,
      physical = case when p_stat = 'physical' then p_value else physical end,
      mental = case when p_stat = 'mental' then p_value else mental end
  where profile_id = (select id from public.profiles where id = p_profile_id and archived_at is null);
  if not found then
    raise exception 'The character is missing or not yours to change' using errcode = '42501';
  end if;
end;
$$;

create or replace function public.place_map_token(p_map_id uuid, p_profile_id text, p_npc_id uuid, p_x real, p_y real)
returns public.map_tokens language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  v_scene public.scenes;
  v_token public.map_tokens;
begin
  if not public.is_master() and (p_npc_id is not null or p_profile_id is distinct from public.current_profile_id()) then
    raise exception 'A player moves only their own token' using errcode = '42501';
  end if;
  if public.is_archived_profile(p_profile_id) then
    raise exception 'The player is removed from the game' using errcode = '55000';
  end if;
  select * into v_scene from public.scenes
  where status = 'active' and selected_map_id = p_map_id and (public.is_master() or not map_hidden)
  for update;
  if not found then
    raise exception 'This map is not on the table' using errcode = '55000';
  end if;
  if p_npc_id is not null and not exists (
    select from public.scene_npcs where scene_id = v_scene.id and npc_id = p_npc_id
  ) then
    raise exception 'The NPC is not in the scene' using errcode = '55000';
  end if;
  update public.map_tokens set x = p_x, y = p_y
  where scene_id = v_scene.id and map_id = p_map_id
    and profile_id is not distinct from p_profile_id and npc_id is not distinct from p_npc_id
  returning * into v_token;
  if not found then
    insert into public.map_tokens (scene_id, map_id, profile_id, npc_id, x, y)
    values (v_scene.id, p_map_id, p_profile_id, p_npc_id, p_x, p_y)
    returning * into v_token;
  end if;
  return v_token;
end;
$$;
