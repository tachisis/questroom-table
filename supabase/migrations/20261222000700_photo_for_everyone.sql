-- «Показать всем»: the photo the master has put on every screen (docs/game-table.md). Goes before the deploy.
-- It belongs to the scene, so it reaches players with the scene row and is over together with the scene.
alter table public.scenes
  add column shown_photo_id uuid references public.scene_photos(id) on delete set null,
  -- Changes with every showing: the same photo shown again opens again
  add column shown_photo_at timestamptz;

-- Not granted to clients: the photo must belong to the active scene and be visible
create function public.show_scene_photo(p_photo_id uuid) returns void language plpgsql security definer
set search_path = pg_catalog, public as $$
declare
  v_scene_id uuid;
begin
  if not public.is_master() then
    raise exception 'Only the master shows photos to everyone' using errcode = '42501';
  end if;
  select id into v_scene_id from public.scenes where status = 'active' for update;
  if v_scene_id is null then
    raise exception 'There is no active scene on the table' using errcode = '55000';
  end if;
  if p_photo_id is not null then
    update public.scene_photos set hidden = false where id = p_photo_id and scene_id = v_scene_id;
    if not found then
      raise exception 'The photo is not in the active scene' using errcode = '22023';
    end if;
  end if;
  update public.scenes
  set shown_photo_id = p_photo_id, shown_photo_at = case when p_photo_id is not null then clock_timestamp() end
  where id = v_scene_id;
end;
$$;
revoke all on function public.show_scene_photo(uuid) from public, anon, authenticated;
grant execute on function public.show_scene_photo(uuid) to authenticated;

-- As before, but a photo hidden from players also leaves their screens
create or replace function public.touch_scene_on_photo_visibility() returns trigger language plpgsql security definer
set search_path = '' as $$
begin
  update public.scenes
  set updated_at = now(),
      shown_photo_id = case when new.hidden and shown_photo_id = new.id then null else shown_photo_id end
  where id = new.scene_id;
  return null;
end;
$$;

-- A finished scene shows nothing, and neither does the same scene restored from history
create function public.clear_shown_photo() returns trigger language plpgsql
set search_path = '' as $$
begin
  new.shown_photo_id := null;
  new.shown_photo_at := null;
  return new;
end;
$$;
revoke all on function public.clear_shown_photo() from public, anon, authenticated;
create trigger scenes_clear_shown_photo before update of status on public.scenes
for each row when (old.status is distinct from new.status)
execute function public.clear_shown_photo();
