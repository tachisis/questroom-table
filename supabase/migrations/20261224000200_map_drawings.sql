-- Maps drawn on the site (docs/map-editor.md). The table and «Материалы» show a drawn map as a picture, like an uploaded one;
-- its elements are kept apart, for the master alone, so that the map can be opened in the editor again.

alter table public.location_maps add column is_drawn boolean not null default false;

create table public.location_map_drawings (
  map_id uuid primary key references public.location_maps (id) on delete cascade,
  elements jsonb not null,
  updated_at timestamptz not null default now(),
  constraint location_map_drawings_is_list check (jsonb_typeof(elements) = 'array'),
  constraint location_map_drawings_size check (octet_length(elements::text) <= 300000)
);

alter table public.location_map_drawings enable row level security;
revoke all on table public.location_map_drawings from public, anon, authenticated;
grant select on table public.location_map_drawings to authenticated;
create policy location_map_drawings_read_master on public.location_map_drawings
  for select to authenticated using ((select public.is_master()));

-- The picture is in Storage by now. The browser makes up the id of a new map, so a repeat after a lost answer
-- does not create a second one.
create function public.save_drawn_map(
  p_map_id uuid, p_location_id uuid, p_label text, p_storage_path text, p_elements jsonb
) returns public.location_maps
    language plpgsql security definer
    set search_path to 'pg_catalog', 'public'
    as $$
declare
  v_map public.location_maps;
  v_label text := btrim(coalesce(p_label, ''), E' \t\r\n');
begin
  if not public.is_master() then
    raise exception 'Only the master draws maps' using errcode = '42501';
  end if;
  if p_map_id is null or v_label = '' then
    raise exception 'Missing map id or label' using errcode = '23514';
  end if;
  if p_storage_path is null or not starts_with(p_storage_path, 'locations/' || p_location_id || '/') then
    raise exception 'The picture belongs to another location' using errcode = '23514';
  end if;

  select * into v_map from public.location_maps where id = p_map_id for update;
  if found then
    if v_map.location_id is distinct from p_location_id or not v_map.is_drawn then
      raise exception 'Not a drawn map of this location' using errcode = '23514';
    end if;
    -- The same rule as for labels and order: players are looking at the maps of this location
    if exists (select from public.scenes where location_id = p_location_id and status = 'active') then
      raise exception 'MAP_LOCATION_IS_LIVE' using errcode = '55000';
    end if;
    update public.location_maps set label = v_label, storage_path = p_storage_path
    where id = p_map_id returning * into v_map;
  else
    insert into public.location_maps (id, location_id, label, storage_path, sort_order, is_drawn)
    values (
      p_map_id, p_location_id, v_label, p_storage_path,
      (select coalesce(max(sort_order), -1) + 1 from public.location_maps where location_id = p_location_id), true
    ) returning * into v_map;
  end if;

  insert into public.location_map_drawings (map_id, elements) values (p_map_id, p_elements)
  on conflict (map_id) do update set elements = excluded.elements, updated_at = now();
  return v_map;
end;
$$;

revoke all on function public.save_drawn_map(uuid, uuid, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.save_drawn_map(uuid, uuid, text, text, jsonb) to authenticated;
