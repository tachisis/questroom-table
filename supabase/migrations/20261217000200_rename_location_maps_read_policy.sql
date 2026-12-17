-- The old name suggested every authenticated user reads all maps. The policy allows the master,
-- or the map selected by the active scene; the new name says so, like npcs_read_master_or_active_scene.
alter policy location_maps_read_authenticated on public.location_maps
  rename to location_maps_read_master_or_active_scene;
