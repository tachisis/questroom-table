-- Shared data is for the participants of the table: a signed-in account must have a profile.
-- npcs, scene_npcs, scene_photos and location_maps show players only what belongs to the active scene. Their policies
-- read scenes with the rights of the caller, so the check on scenes covers them.
alter policy characters_read_authenticated on public.characters
  using ((select public.current_profile_id()) is not null);
alter policy locations_read_authenticated on public.locations
  using ((select public.current_profile_id()) is not null);
alter policy table_state_read_authenticated on public.table_state
  using ((select public.current_profile_id()) is not null);
alter policy rolls_read_authenticated on public.rolls
  using ((select public.current_profile_id()) is not null);
alter policy scenes_read_master_or_active on public.scenes
  using ((select public.is_master()) or (status = 'active' and (select public.current_profile_id()) is not null));
alter policy character_secrets_read_allowed on public.character_secrets
  using (
    (select public.is_master())
    or (visibility = 'all' and (select public.current_profile_id()) is not null)
    or (visibility = 'selected' and public.is_character_secret_reader(id))
  );

-- The function reads the tables with its own rights, so it needs its own check. A restrictive policy keeps the function
-- itself as it is.
create policy questroom_assets_select_participants on storage.objects
  as restrictive for select to authenticated
  using (
    bucket_id not in ('scene-photos', 'location-maps', 'portraits')
    or (select public.current_profile_id()) is not null
  );

-- Who is online: a private channel, open to participants only
create policy table_presence_read_participants on realtime.messages
  for select to authenticated
  using (
    extension = 'presence'
    and (select realtime.topic()) = 'questroom-table-presence'
    and (select public.current_profile_id()) is not null
  );
create policy table_presence_track_participants on realtime.messages
  for insert to authenticated
  with check (
    extension = 'presence'
    and (select realtime.topic()) = 'questroom-table-presence'
    and (select public.current_profile_id()) is not null
  );
