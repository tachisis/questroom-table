-- Goes AFTER the deploy: the site before it subscribes to these tables, and Realtime refuses a whole channel
-- that names a table outside the publication. The signal is materials_refresh, see 20261223000300.
alter publication supabase_realtime drop table public.locations, public.location_maps;
