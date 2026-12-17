-- Supabase grants anon and authenticated every table privilege by default. Earlier migrations narrowed
-- select/insert/update/delete, but REFERENCES, TRIGGER and TRUNCATE stayed on every public table.
-- The Data API cannot use them, yet TRUNCATE bypasses RLS: nothing in the app needs them.
revoke truncate, trigger, references on all tables in schema public from anon, authenticated;

-- Keep future tables created by postgres (SQL Editor, migrations) from getting them back.
alter default privileges for role postgres in schema public
  revoke truncate, trigger, references on tables from anon, authenticated;
