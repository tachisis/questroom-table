-- «Убрать из материалов» is gone: a location is either in «Материалы» or deleted (docs/materials.md).
-- Locations removed earlier come back closed: a removed one could not be open to players.
-- Applied after the deploy: the previous version of the site reads the column. The check on it goes with it.
alter table public.location_materials drop column is_in_materials;
