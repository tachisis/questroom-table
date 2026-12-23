-- A change of the NPCs of a scene reaches the table through scenes.updated_at, like photos and names do. A ready scene
-- too: the master sees the number of its NPCs while no scene is active.
-- Goes before the deploy: the site before it gets the same signal twice, which only means an extra re-read.
create function public.touch_scene_on_npc_set() returns trigger language plpgsql security definer
set search_path = pg_catalog, public as $$
begin
  update public.scenes set updated_at = now()
  where id = coalesce(new.scene_id, old.scene_id) and status in ('ready', 'active');
  return null;
end;
$$;
revoke all on function public.touch_scene_on_npc_set() from public, anon, authenticated;
create trigger scene_npcs_touch_scene after insert or delete on public.scene_npcs
for each row execute function public.touch_scene_on_npc_set();
