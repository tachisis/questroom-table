-- Hiding a photo makes its row invisible to players, and Supabase Realtime sends no event for a row the
-- subscriber can no longer see. Touching the scene gives players an event they can see, and the table
-- re-reads the visible photos on it (docs/decisions.md, 2026-12-15 and 2026-12-20).

create or replace function public.touch_scene_on_photo_visibility()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.scenes
  set updated_at = now()
  where id = new.scene_id;
  return null;
end;
$$;

revoke all on function public.touch_scene_on_photo_visibility() from public, anon, authenticated;

create trigger scene_photos_touch_scene_on_hide
after update of hidden on public.scene_photos
for each row
when (old.hidden is distinct from new.hidden)
execute function public.touch_scene_on_photo_visibility();
