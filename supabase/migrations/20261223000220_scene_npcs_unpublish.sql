-- Goes AFTER the deploy: the site before it subscribes to scene_npcs, and Realtime refuses a whole channel
-- that names a table outside the publication. The signal is scenes.updated_at, see 20261223000210.
alter publication supabase_realtime drop table public.scene_npcs;
