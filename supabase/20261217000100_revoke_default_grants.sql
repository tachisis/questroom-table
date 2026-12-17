-- Supabase grants anon and authenticated every table privilege by default. Earlier migrations narrowed
-- select/insert/update/delete, but REFERENCES, TRIGGER, TRUNCATE and MAINTAIN stayed on every public table.
-- The Data API cannot use them, yet TRUNCATE bypasses RLS and MAINTAIN allows LOCK TABLE: nothing in the app needs them.
-- MAINTAIN (Postgres 17) is not listed in information_schema.role_table_grants; check it with has_table_privilege.
revoke truncate, trigger, references, maintain on all tables in schema public from anon, authenticated;

-- Keep future tables created by postgres (SQL Editor, migrations) from getting them back.
alter default privileges for role postgres in schema public
  revoke truncate, trigger, references, maintain on tables from anon, authenticated;
