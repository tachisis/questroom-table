-- The whole database of the site in one migration, without people, characters and texts of any particular game.
-- A new project gets it with `supabase db push`; the master is then created with supabase/create-master.sql (README).
-- It replaces the migrations 20261212000000–20261223000700, which live on in the git history. The projects that went
-- through them already have this schema: there the migration is only marked as applied and never runs.

-- ---------- settings ----------

-- Functions are created before some of the things they mention
set check_function_bodies = false;

-- Supabase may give new tables and functions to guests and players by default. Here a new table is
-- closed until a migration opens it: a forgotten grant is noticed at once, a forgotten revoke is not.
-- Functions differ: Postgres lets PUBLIC call every new one, so a migration still has to revoke that itself. TRUNCATE bypasses RLS and MAINTAIN allows LOCK TABLE.
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated, service_role;
alter default privileges for role postgres in schema public revoke all on functions from anon, authenticated, service_role;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated, service_role;
alter default privileges for role postgres in schema public
  grant truncate, trigger, references, maintain on tables to service_role;

-- ---------- tables ----------

-- Participants. The list is readable before sign-in, without the link to the Auth user. The master is a role of the site,
-- players are added on the site (docs/players.md).
CREATE TABLE public.profiles (
    id text NOT NULL,
    email text NOT NULL,
    auth_user_id uuid NOT NULL,
    name text NOT NULL,
    icon text,
    "position" integer NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    archived_at timestamp with time zone,
    icon_svg text,
    CONSTRAINT profiles_icon_check CHECK ((icon ~ '^[a-z][a-z0-9-]{0,31}$'::text)),
    CONSTRAINT profiles_icon_svg_check CHECK (((octet_length(icon_svg) <= 10240) AND (icon_svg ~ '^<svg[[:space:]/>]'::text))),
    CONSTRAINT profiles_id_check CHECK ((id ~ '^[a-z][a-z0-9_]{0,31}$'::text)),
    CONSTRAINT profiles_master_is_active CHECK (((id <> 'master'::text) OR (archived_at IS NULL))),
    CONSTRAINT profiles_name_check CHECK (((name = btrim(name)) AND ((char_length(name) >= 1) AND (char_length(name) <= 10)))),
    CONSTRAINT profiles_one_icon_check CHECK (((icon IS NULL) OR (icon_svg IS NULL))),
    CONSTRAINT profiles_position_check CHECK (("position" >= 0)),
    CONSTRAINT profiles_email_key UNIQUE (email),
    CONSTRAINT profiles_pkey PRIMARY KEY (id),
    CONSTRAINT profiles_position_key UNIQUE ("position") DEFERRABLE
);

CREATE TABLE public.table_state (
    id integer DEFAULT 1 NOT NULL,
    active_scene_id uuid,
    active_map_id uuid,
    scene_line_text text DEFAULT ''::text NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT table_state_id_check CHECK ((id = 1)),
    CONSTRAINT table_state_pkey PRIMARY KEY (id)
);

CREATE TABLE public.locations (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    title text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT locations_pkey PRIMARY KEY (id)
);

-- A table of its own: a player reads the locations row of the active scene, and RLS does not hide single columns
CREATE TABLE public.location_materials (
    location_id uuid NOT NULL,
    description text DEFAULT ''::text NOT NULL,
    background_path text,
    is_in_materials boolean DEFAULT true NOT NULL,
    is_open_to_players boolean DEFAULT false NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT location_materials_open_in_materials CHECK ((is_in_materials OR (NOT is_open_to_players))),
    CONSTRAINT location_materials_pkey PRIMARY KEY (location_id)
);

CREATE TABLE public.location_master_notes (
    location_id uuid NOT NULL,
    content text DEFAULT ''::text NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT location_master_notes_pkey PRIMARY KEY (location_id)
);

CREATE TABLE public.location_maps (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    location_id uuid NOT NULL,
    label text NOT NULL,
    storage_path text NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    is_open_to_players boolean DEFAULT false NOT NULL,
    CONSTRAINT location_maps_id_location_id_key UNIQUE (id, location_id),
    CONSTRAINT location_maps_pkey PRIMARY KEY (id)
);

CREATE TABLE public.scenes (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    location_id uuid,
    selected_map_id uuid,
    title text NOT NULL,
    status text DEFAULT 'ready'::text NOT NULL,
    scene_line_text text DEFAULT ''::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    completed_at timestamp with time zone,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    map_hidden boolean DEFAULT false NOT NULL,
    shown_photo_id uuid,
    shown_photo_at timestamp with time zone,
    CONSTRAINT scenes_check CHECK (((status = 'completed'::text) = (completed_at IS NOT NULL))),
    CONSTRAINT scenes_location_before_completion CHECK (((location_id IS NOT NULL) OR (status = 'completed'::text))),
    CONSTRAINT scenes_status_check CHECK ((status = ANY (ARRAY['ready'::text, 'active'::text, 'completed'::text]))),
    CONSTRAINT scenes_pkey PRIMARY KEY (id)
);

-- Not a column of scenes: players read the scenes row, and RLS does not hide single columns
CREATE TABLE public.scene_master_notes (
    scene_id uuid NOT NULL,
    content text DEFAULT ''::text NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT scene_master_notes_pkey PRIMARY KEY (scene_id)
);

CREATE TABLE public.scene_photos (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    scene_id uuid NOT NULL,
    storage_path text NOT NULL,
    caption text DEFAULT ''::text NOT NULL,
    hidden boolean DEFAULT false NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT scene_photos_pkey PRIMARY KEY (id)
);

CREATE TABLE public.scene_history_snapshots (
    scene_id uuid NOT NULL,
    snapshot jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT scene_history_snapshots_pkey PRIMARY KEY (scene_id)
);

CREATE TABLE public.npcs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    occupation text DEFAULT ''::text NOT NULL,
    portrait_path text,
    sleep smallint DEFAULT 10 NOT NULL,
    hunger smallint DEFAULT 10 NOT NULL,
    physical smallint DEFAULT 10 NOT NULL,
    mental smallint DEFAULT 10 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    revealed boolean DEFAULT false NOT NULL,
    CONSTRAINT npcs_hunger_check CHECK (((hunger >= 1) AND (hunger <= 10))),
    CONSTRAINT npcs_mental_check CHECK (((mental >= 1) AND (mental <= 10))),
    CONSTRAINT npcs_physical_check CHECK (((physical >= 1) AND (physical <= 10))),
    CONSTRAINT npcs_sleep_check CHECK (((sleep >= 1) AND (sleep <= 10))),
    CONSTRAINT npcs_pkey PRIMARY KEY (id)
);

CREATE TABLE public.npc_notes (
    npc_id uuid NOT NULL,
    content text DEFAULT ''::text NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT npc_notes_pkey PRIMARY KEY (npc_id)
);

CREATE TABLE public.scene_npcs (
    scene_id uuid NOT NULL,
    npc_id uuid NOT NULL,
    CONSTRAINT scene_npcs_pkey PRIMARY KEY (scene_id, npc_id)
);

-- An NPC of a scene the players do not know is there. A table of its own and not a column of scene_npcs:
-- restore_scene writes scene_npcs anew, and Realtime sends DELETE events of a published table to everyone.
CREATE TABLE public.scene_npc_ambush (
    scene_id uuid NOT NULL,
    npc_id uuid NOT NULL,
    CONSTRAINT scene_npc_ambush_pkey PRIMARY KEY (scene_id, npc_id)
);

-- A place on one map of one scene, as fractions of the width and the height of the picture.
-- A completed scene keeps its rows, so a restored one has them back.
CREATE TABLE public.map_tokens (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    scene_id uuid NOT NULL,
    map_id uuid NOT NULL,
    profile_id text,
    npc_id uuid,
    x real NOT NULL,
    y real NOT NULL,
    CONSTRAINT map_tokens_check CHECK ((num_nonnulls(profile_id, npc_id) = 1)),
    CONSTRAINT map_tokens_profile_id_check CHECK ((profile_id <> 'master'::text)),
    CONSTRAINT map_tokens_x_check CHECK (((x >= (0)::double precision) AND (x <= (1)::double precision))),
    CONSTRAINT map_tokens_y_check CHECK (((y >= (0)::double precision) AND (y <= (1)::double precision))),
    CONSTRAINT map_tokens_pkey PRIMARY KEY (id),
    CONSTRAINT map_tokens_scene_id_map_id_npc_id_key UNIQUE (scene_id, map_id, npc_id),
    CONSTRAINT map_tokens_scene_id_map_id_profile_id_key UNIQUE (scene_id, map_id, profile_id)
);

CREATE TABLE public.characters (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    profile_id text NOT NULL,
    name text NOT NULL,
    occupation text DEFAULT ''::text NOT NULL,
    portrait_path text,
    sleep smallint DEFAULT 10 NOT NULL,
    hunger smallint DEFAULT 10 NOT NULL,
    physical smallint DEFAULT 10 NOT NULL,
    mental smallint DEFAULT 10 NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT characters_hunger_check CHECK (((hunger >= 1) AND (hunger <= 10))),
    CONSTRAINT characters_mental_check CHECK (((mental >= 1) AND (mental <= 10))),
    CONSTRAINT characters_physical_check CHECK (((physical >= 1) AND (physical <= 10))),
    CONSTRAINT characters_sleep_check CHECK (((sleep >= 1) AND (sleep <= 10))),
    CONSTRAINT characters_pkey PRIMARY KEY (id),
    CONSTRAINT characters_profile_id_key UNIQUE (profile_id)
);

CREATE TABLE public.character_notes (
    profile_id text NOT NULL,
    content text DEFAULT ''::text NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT character_notes_pkey PRIMARY KEY (profile_id)
);

-- What changed in a player's stats and why (docs/game-table.md, «Показатели»)
CREATE TABLE public.stat_changes (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    profile_id text NOT NULL,
    stat text NOT NULL,
    delta smallint NOT NULL,
    reason text DEFAULT ''::text NOT NULL,
    created_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
    CONSTRAINT stat_changes_delta_check CHECK ((delta <> 0)),
    CONSTRAINT stat_changes_reason_check CHECK ((char_length(reason) <= 120)),
    CONSTRAINT stat_changes_stat_check CHECK ((stat = ANY (ARRAY['sleep'::text, 'hunger'::text, 'physical'::text, 'mental'::text]))),
    CONSTRAINT stat_changes_pkey PRIMARY KEY (id)
);

CREATE TABLE public.character_dossiers (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    npc_id uuid,
    profile_id text,
    alias text DEFAULT ''::text NOT NULL,
    role_description text DEFAULT ''::text NOT NULL,
    age text DEFAULT ''::text NOT NULL,
    status text DEFAULT 'unknown'::text NOT NULL,
    biography text DEFAULT ''::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT character_dossiers_age_check CHECK ((age ~ '^([0-9]+|неизвестен)?$'::text)),
    CONSTRAINT character_dossiers_check CHECK ((num_nonnulls(npc_id, profile_id) = 1)),
    CONSTRAINT character_dossiers_status_check CHECK ((status = ANY (ARRAY['alive'::text, 'dead'::text, 'unknown'::text]))),
    CONSTRAINT character_dossiers_npc_id_key UNIQUE (npc_id),
    CONSTRAINT character_dossiers_pkey PRIMARY KEY (id),
    CONSTRAINT character_dossiers_profile_id_key UNIQUE (profile_id)
);

CREATE TABLE public.character_relations (
    first_id uuid NOT NULL,
    second_id uuid NOT NULL,
    CONSTRAINT character_relations_check CHECK ((first_id < second_id)),
    CONSTRAINT character_relations_pkey PRIMARY KEY (first_id, second_id)
);

CREATE TABLE public.character_secrets (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    dossier_id uuid NOT NULL,
    body text NOT NULL,
    visibility text DEFAULT 'master'::text NOT NULL,
    "position" integer NOT NULL,
    CONSTRAINT character_secrets_body_check CHECK ((btrim(body) <> ''::text)),
    CONSTRAINT character_secrets_visibility_check CHECK ((visibility = ANY (ARRAY['master'::text, 'selected'::text, 'all'::text]))),
    CONSTRAINT character_secrets_pkey PRIMARY KEY (id)
);

CREATE TABLE public.character_secret_readers (
    secret_id uuid NOT NULL,
    profile_id text NOT NULL,
    CONSTRAINT character_secret_readers_pkey PRIMARY KEY (secret_id, profile_id)
);

-- d20 rolls. The value comes from the client: the 3D die decides where it lands.
CREATE TABLE public.rolls (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    profile_id text NOT NULL,
    value smallint NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    label text,
    stat_value smallint,
    CONSTRAINT rolls_label_check CHECK ((((char_length(label) >= 1) AND (char_length(label) <= 40)) AND (label = btrim(label)))),
    CONSTRAINT rolls_stat_value_check CHECK (((stat_value >= 1) AND (stat_value <= 10))),
    CONSTRAINT rolls_value_check CHECK (((value >= 1) AND (value <= 20))),
    CONSTRAINT rolls_pkey PRIMARY KEY (id)
);

-- A separate table, not a flag on rolls: a hidden roll must not push a public one out of the last 30, and Realtime
-- sends DELETE events of a published table to everyone. For the same reason this table is not published.
CREATE TABLE public.hidden_rolls (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    value smallint NOT NULL,
    label text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT hidden_rolls_label_check CHECK ((((char_length(label) >= 1) AND (char_length(label) <= 40)) AND (label = btrim(label)))),
    CONSTRAINT hidden_rolls_value_check CHECK (((value >= 1) AND (value <= 20))),
    CONSTRAINT hidden_rolls_pkey PRIMARY KEY (id)
);

-- One open request per player: a new one replaces the old one
CREATE TABLE public.roll_requests (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    profile_id text NOT NULL,
    label text NOT NULL,
    stat text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT roll_requests_label_check CHECK ((((char_length(label) >= 1) AND (char_length(label) <= 40)) AND (label = btrim(label)))),
    CONSTRAINT roll_requests_profile_id_check CHECK ((profile_id <> 'master'::text)),
    CONSTRAINT roll_requests_stat_check CHECK ((stat = ANY (ARRAY['sleep'::text, 'hunger'::text, 'physical'::text, 'mental'::text]))),
    CONSTRAINT roll_requests_pkey PRIMARY KEY (id),
    CONSTRAINT roll_requests_profile_id_key UNIQUE (profile_id)
);

-- Both sender columns empty: the anonym. Both recipient columns empty: a reply to the anonym.
-- DELETE events reach every subscriber without RLS, so the messages themselves are not published.
CREATE TABLE public.phone_messages (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    recipient_profile_id text,
    body text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    sender_profile_id text,
    sender_npc_id uuid,
    recipient_npc_id uuid,
    read_at timestamp with time zone,
    CONSTRAINT phone_messages_body_check CHECK (((length(btrim(body)) >= 1) AND (length(btrim(body)) <= 1000))),
    CONSTRAINT phone_messages_has_player CHECK ((num_nonnulls(sender_profile_id, recipient_profile_id) >= 1)),
    CONSTRAINT phone_messages_not_to_self CHECK ((sender_profile_id IS DISTINCT FROM recipient_profile_id)),
    CONSTRAINT phone_messages_one_recipient CHECK ((num_nonnulls(recipient_profile_id, recipient_npc_id) <= 1)),
    CONSTRAINT phone_messages_one_sender CHECK ((num_nonnulls(sender_profile_id, sender_npc_id) <= 1)),
    CONSTRAINT phone_messages_recipient_profile_id_check CHECK ((recipient_profile_id <> 'master'::text)),
    CONSTRAINT phone_messages_sender_profile_id_check CHECK ((sender_profile_id <> 'master'::text)),
    CONSTRAINT phone_messages_pkey PRIMARY KEY (id)
);

-- A player's link to an NPC: a contact of the phone book or an unknown sender. A player sees the NPC
-- under this id, never under npc_id: the catalog would give the name away. label is the player's own name for the number.
CREATE TABLE public.phone_contacts (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    profile_id text NOT NULL,
    npc_id uuid NOT NULL,
    in_book boolean NOT NULL,
    has_written boolean DEFAULT false NOT NULL,
    number text NOT NULL,
    label text DEFAULT ''::text NOT NULL,
    CONSTRAINT phone_contacts_label_check CHECK (((label = btrim(label)) AND (char_length(label) <= 60))),
    CONSTRAINT phone_contacts_number_check CHECK ((number ~ '^[0-9]{4}$'::text)),
    CONSTRAINT phone_contacts_profile_id_check CHECK ((profile_id <> 'master'::text)),
    CONSTRAINT phone_contacts_pkey PRIMARY KEY (id),
    CONSTRAINT phone_contacts_profile_id_npc_id_key UNIQUE (profile_id, npc_id),
    CONSTRAINT phone_contacts_profile_id_number_key UNIQUE (profile_id, number)
);

CREATE TABLE public.world_articles (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    title text NOT NULL,
    body text DEFAULT ''::text NOT NULL,
    image_path text,
    is_open_to_players boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT world_articles_title_check CHECK ((btrim(title, E' \t\r\n') <> ''::text)),
    CONSTRAINT world_articles_pkey PRIMARY KEY (id)
);

CREATE TABLE public.rule_sections (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    title text NOT NULL,
    body text DEFAULT ''::text NOT NULL,
    sort_order integer GENERATED BY DEFAULT AS IDENTITY NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT rule_sections_title_check CHECK ((btrim(title, E' \t\r\n') <> ''::text)),
    CONSTRAINT rule_sections_pkey PRIMARY KEY (id)
);

-- One row without any data. Any account may read it: the policy is checked after the change, and with a check of
-- the profile the removed player would never hear about the removal.
CREATE TABLE public.profile_list_refresh (
    id smallint DEFAULT 1 NOT NULL,
    revision uuid DEFAULT gen_random_uuid() NOT NULL,
    CONSTRAINT profile_list_refresh_id_check CHECK ((id = 1)),
    CONSTRAINT profile_list_refresh_pkey PRIMARY KEY (id)
);

-- Only the recipient sees their refresh signal. No secret identifiers are published.
CREATE TABLE public.character_refresh (
    recipient text NOT NULL,
    revision uuid DEFAULT gen_random_uuid() NOT NULL,
    CONSTRAINT character_refresh_pkey PRIMARY KEY (recipient)
);

-- «Read again» signal, one row per profile, as character_refresh. No text and no ids of messages.
CREATE TABLE public.phone_refresh (
    recipient text NOT NULL,
    revision uuid DEFAULT gen_random_uuid() NOT NULL,
    CONSTRAINT phone_refresh_pkey PRIMARY KEY (recipient)
);

-- One row whose revision changes when players may see something else in «Материалы». It carries no ID and no text.
CREATE TABLE public.materials_refresh (
    id smallint DEFAULT 1 NOT NULL,
    revision uuid DEFAULT gen_random_uuid() NOT NULL,
    CONSTRAINT materials_refresh_id_check CHECK ((id = 1)),
    CONSTRAINT materials_refresh_pkey PRIMARY KEY (id)
);

-- ---------- links between tables ----------

ALTER TABLE public.character_dossiers
    ADD CONSTRAINT character_dossiers_npc_id_fkey FOREIGN KEY (npc_id) REFERENCES public.npcs(id) ON DELETE CASCADE;
ALTER TABLE public.character_dossiers
    ADD CONSTRAINT character_dossiers_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.character_notes
    ADD CONSTRAINT character_notes_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.character_refresh
    ADD CONSTRAINT character_refresh_recipient_fkey FOREIGN KEY (recipient) REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.character_relations
    ADD CONSTRAINT character_relations_first_id_fkey FOREIGN KEY (first_id) REFERENCES public.character_dossiers(id) ON DELETE CASCADE;
ALTER TABLE public.character_relations
    ADD CONSTRAINT character_relations_second_id_fkey FOREIGN KEY (second_id) REFERENCES public.character_dossiers(id) ON DELETE CASCADE;
ALTER TABLE public.character_secret_readers
    ADD CONSTRAINT character_secret_readers_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.character_secret_readers
    ADD CONSTRAINT character_secret_readers_secret_id_fkey FOREIGN KEY (secret_id) REFERENCES public.character_secrets(id) ON DELETE CASCADE;
ALTER TABLE public.character_secrets
    ADD CONSTRAINT character_secrets_dossier_id_fkey FOREIGN KEY (dossier_id) REFERENCES public.character_dossiers(id) ON DELETE CASCADE;
ALTER TABLE public.characters
    ADD CONSTRAINT characters_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.location_maps
    ADD CONSTRAINT location_maps_location_id_fkey FOREIGN KEY (location_id) REFERENCES public.locations(id) ON DELETE CASCADE;
ALTER TABLE public.location_master_notes
    ADD CONSTRAINT location_master_notes_location_id_fkey FOREIGN KEY (location_id) REFERENCES public.locations(id) ON DELETE CASCADE;
ALTER TABLE public.location_materials
    ADD CONSTRAINT location_materials_location_id_fkey FOREIGN KEY (location_id) REFERENCES public.locations(id) ON DELETE CASCADE;
ALTER TABLE public.map_tokens
    ADD CONSTRAINT map_tokens_map_id_fkey FOREIGN KEY (map_id) REFERENCES public.location_maps(id) ON DELETE CASCADE;
ALTER TABLE public.map_tokens
    ADD CONSTRAINT map_tokens_npc_id_fkey FOREIGN KEY (npc_id) REFERENCES public.npcs(id) ON DELETE CASCADE;
ALTER TABLE public.map_tokens
    ADD CONSTRAINT map_tokens_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.characters(profile_id) ON DELETE CASCADE;
ALTER TABLE public.map_tokens
    ADD CONSTRAINT map_tokens_scene_id_fkey FOREIGN KEY (scene_id) REFERENCES public.scenes(id) ON DELETE CASCADE;
ALTER TABLE public.npc_notes
    ADD CONSTRAINT npc_notes_npc_id_fkey FOREIGN KEY (npc_id) REFERENCES public.npcs(id) ON DELETE CASCADE;
ALTER TABLE public.phone_contacts
    ADD CONSTRAINT phone_contacts_npc_id_fkey FOREIGN KEY (npc_id) REFERENCES public.npcs(id) ON DELETE CASCADE;
ALTER TABLE public.phone_contacts
    ADD CONSTRAINT phone_contacts_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.phone_messages
    ADD CONSTRAINT phone_messages_recipient_npc_id_fkey FOREIGN KEY (recipient_npc_id) REFERENCES public.npcs(id) ON DELETE CASCADE;
ALTER TABLE public.phone_messages
    ADD CONSTRAINT phone_messages_recipient_profile_id_fkey FOREIGN KEY (recipient_profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.phone_messages
    ADD CONSTRAINT phone_messages_sender_npc_id_fkey FOREIGN KEY (sender_npc_id) REFERENCES public.npcs(id) ON DELETE CASCADE;
ALTER TABLE public.phone_messages
    ADD CONSTRAINT phone_messages_sender_profile_id_fkey FOREIGN KEY (sender_profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.phone_refresh
    ADD CONSTRAINT phone_refresh_recipient_fkey FOREIGN KEY (recipient) REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.profiles
    ADD CONSTRAINT profiles_auth_user_id_fkey FOREIGN KEY (auth_user_id) REFERENCES auth.users(id) ON DELETE RESTRICT;
ALTER TABLE public.roll_requests
    ADD CONSTRAINT roll_requests_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.rolls
    ADD CONSTRAINT rolls_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.scene_history_snapshots
    ADD CONSTRAINT scene_history_snapshots_scene_id_fkey FOREIGN KEY (scene_id) REFERENCES public.scenes(id) ON DELETE CASCADE;
ALTER TABLE public.scene_master_notes
    ADD CONSTRAINT scene_master_notes_scene_id_fkey FOREIGN KEY (scene_id) REFERENCES public.scenes(id) ON DELETE CASCADE;
ALTER TABLE public.scene_npc_ambush
    ADD CONSTRAINT scene_npc_ambush_npc_id_fkey FOREIGN KEY (npc_id) REFERENCES public.npcs(id) ON DELETE CASCADE;
ALTER TABLE public.scene_npc_ambush
    ADD CONSTRAINT scene_npc_ambush_scene_id_fkey FOREIGN KEY (scene_id) REFERENCES public.scenes(id) ON DELETE CASCADE;
ALTER TABLE public.scene_npcs
    ADD CONSTRAINT scene_npcs_npc_id_fkey FOREIGN KEY (npc_id) REFERENCES public.npcs(id) ON DELETE RESTRICT;
ALTER TABLE public.scene_npcs
    ADD CONSTRAINT scene_npcs_scene_id_fkey FOREIGN KEY (scene_id) REFERENCES public.scenes(id) ON DELETE CASCADE;
ALTER TABLE public.scene_photos
    ADD CONSTRAINT scene_photos_scene_id_fkey FOREIGN KEY (scene_id) REFERENCES public.scenes(id) ON DELETE CASCADE;
ALTER TABLE public.scenes
    ADD CONSTRAINT scenes_location_id_fkey FOREIGN KEY (location_id) REFERENCES public.locations(id) ON DELETE RESTRICT;
ALTER TABLE public.scenes
    ADD CONSTRAINT scenes_selected_map_location_fk FOREIGN KEY (selected_map_id, location_id) REFERENCES public.location_maps(id, location_id) ON DELETE RESTRICT;
ALTER TABLE public.scenes
    ADD CONSTRAINT scenes_shown_photo_id_fkey FOREIGN KEY (shown_photo_id) REFERENCES public.scene_photos(id) ON DELETE SET NULL;
ALTER TABLE public.stat_changes
    ADD CONSTRAINT stat_changes_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.table_state
    ADD CONSTRAINT table_state_active_map_fk FOREIGN KEY (active_map_id) REFERENCES public.location_maps(id) ON DELETE RESTRICT;
ALTER TABLE public.table_state
    ADD CONSTRAINT table_state_active_scene_id_fkey FOREIGN KEY (active_scene_id) REFERENCES public.scenes(id) ON DELETE SET NULL;

-- ---------- indexes ----------

CREATE INDEX character_relations_reverse ON public.character_relations USING btree (second_id);
CREATE INDEX character_secret_readers_profile ON public.character_secret_readers USING btree (profile_id);
CREATE INDEX character_secrets_dossier ON public.character_secrets USING btree (dossier_id);
CREATE INDEX hidden_rolls_created_idx ON public.hidden_rolls USING btree (created_at DESC);
CREATE INDEX location_maps_location_order_idx ON public.location_maps USING btree (location_id, sort_order);
CREATE INDEX map_tokens_map_idx ON public.map_tokens USING btree (map_id);
CREATE INDEX map_tokens_npc_idx ON public.map_tokens USING btree (npc_id);
CREATE INDEX map_tokens_profile_idx ON public.map_tokens USING btree (profile_id);
CREATE INDEX phone_contacts_npc_idx ON public.phone_contacts USING btree (npc_id);
CREATE INDEX phone_messages_recipient_npc_idx ON public.phone_messages USING btree (recipient_npc_id, created_at DESC, id DESC);
CREATE INDEX phone_messages_recipient_profile_idx ON public.phone_messages USING btree (recipient_profile_id, created_at DESC, id DESC);
CREATE INDEX phone_messages_sender_npc_idx ON public.phone_messages USING btree (sender_npc_id, created_at DESC, id DESC);
CREATE INDEX phone_messages_sender_profile_idx ON public.phone_messages USING btree (sender_profile_id, created_at DESC, id DESC);
CREATE UNIQUE INDEX profiles_auth_user_id_key ON public.profiles USING btree (auth_user_id);
-- Names differ regardless of letter case and of «е» and «ё»
CREATE UNIQUE INDEX profiles_name_key ON public.profiles USING btree (replace(lower(name), 'ё'::text, 'е'::text));
CREATE INDEX rolls_created_idx ON public.rolls USING btree (created_at DESC);
CREATE INDEX scene_npc_ambush_npc_idx ON public.scene_npc_ambush USING btree (npc_id);
CREATE INDEX scene_npcs_npc_idx ON public.scene_npcs USING btree (npc_id);
CREATE INDEX scene_photos_scene_order_idx ON public.scene_photos USING btree (scene_id, sort_order);
CREATE UNIQUE INDEX scenes_single_active ON public.scenes USING btree (status) WHERE (status = 'active'::text);
CREATE INDEX scenes_status_created_idx ON public.scenes USING btree (status, created_at DESC);
CREATE INDEX scenes_updated_at_idx ON public.scenes USING btree (updated_at DESC);
CREATE INDEX stat_changes_profile_created_idx ON public.stat_changes USING btree (profile_id, created_at DESC);

-- ---------- functions ----------

CREATE FUNCTION public.add_location_to_materials() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
begin
  insert into public.location_materials (location_id) values (new.id);
  return null;
end;
$$;

REVOKE ALL ON FUNCTION public.add_location_to_materials() FROM PUBLIC;

-- ±1 for the selected players in one statement, so that concurrent clicks do not overwrite each other.
-- Runs with the caller's rights: RLS on characters lets only the master change a row. Removed players are left out.
CREATE FUNCTION public.adjust_player_stat(p_profile_ids text[], p_stat text, p_delta integer, p_reason text DEFAULT ''::text) RETURNS void
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog', 'public'
    AS $$
begin
  if p_stat not in ('sleep', 'hunger', 'physical', 'mental') then
    raise exception 'Unknown stat %', p_stat using errcode = '22023';
  end if;

  if p_delta not in (-1, 1) then
    raise exception 'Stat step must be -1 or 1' using errcode = '22023';
  end if;

  perform public.use_stat_reason(p_reason);
  update public.characters
  set sleep = case when p_stat = 'sleep' then least(10, greatest(1, sleep + p_delta)) else sleep end,
      hunger = case when p_stat = 'hunger' then least(10, greatest(1, hunger + p_delta)) else hunger end,
      physical = case when p_stat = 'physical' then least(10, greatest(1, physical + p_delta)) else physical end,
      mental = case when p_stat = 'mental' then least(10, greatest(1, mental + p_delta)) else mental end
  where profile_id in (
    select id from public.profiles where id = any (p_profile_ids) and id <> 'master' and archived_at is null
  );
end;
$$;

REVOKE ALL ON FUNCTION public.adjust_player_stat(p_profile_ids text[], p_stat text, p_delta integer, p_reason text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.adjust_player_stat(p_profile_ids text[], p_stat text, p_delta integer, p_reason text) TO authenticated;

-- PostgREST computed fields (select=*,alias): the scene editor and the table show the alias
-- when the full name is empty
CREATE FUNCTION public.alias(public.characters) RETURNS text
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $_$
  select coalesce((select d.alias from public.character_dossiers d where d.profile_id = $1.profile_id), '');
$_$;

REVOKE ALL ON FUNCTION public.alias(public.characters) FROM PUBLIC;
GRANT ALL ON FUNCTION public.alias(public.characters) TO authenticated;

CREATE FUNCTION public.alias(public.npcs) RETURNS text
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $_$
  select coalesce((select d.alias from public.character_dossiers d where d.npc_id = $1.id), '');
$_$;

REVOKE ALL ON FUNCTION public.alias(public.npcs) FROM PUBLIC;
GRANT ALL ON FUNCTION public.alias(public.npcs) TO authenticated;

-- Contacts and the catalog are put together by the server, so their screens have to read them again.
-- A request to roll is not kept: weeks later it would only confuse the returned player.
CREATE FUNCTION public.apply_profile_archiving() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
begin
  if new.archived_at is not null then
    delete from public.roll_requests where profile_id = new.id;
  end if;
  return null;
end;
$$;

REVOKE ALL ON FUNCTION public.apply_profile_archiving() FROM PUBLIC;

-- May be repeated: the Edge Function does so when the block in Auth has failed
CREATE FUNCTION public.archive_player(p_id text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
begin
  perform public.lock_player_list();
  if not exists (select from public.profiles where id = p_id and id <> 'master') then
    raise exception 'PLAYER_NOT_FOUND';
  end if;
  update public.profiles set archived_at = now() where id = p_id and archived_at is null;
  perform public.drop_player_sessions(p_id);
end;
$$;

REVOKE ALL ON FUNCTION public.archive_player(p_id text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.archive_player(p_id text) TO authenticated;

-- A file is deleted only when nothing shows it; a completed scene holds a file only through its snapshot
CREATE FUNCTION public.can_delete_questroom_asset(p_bucket_id text, p_name text) RETURNS boolean
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'storage'
    AS $$
declare
  v_folders text[] := storage.foldername(p_name);
  v_scene_id text;
  v_npc_id text;
  v_filename text;
begin
  if auth.role() is distinct from 'authenticated' then
    return false;
  end if;

  if not public.is_master() then
    return false;
  end if;

  if p_bucket_id = 'scene-photos' then
    if coalesce(array_length(v_folders, 1), 0) <> 2
      or v_folders[1] <> 'scenes' then
      return false;
    end if;
    v_scene_id := v_folders[2];
    return not exists (
      select 1
      from public.scene_photos p
      join public.scenes s on s.id = p.scene_id
      where p.storage_path = p_name and s.status = 'active'
    ) and not exists (
      select 1 from public.scenes s
      where s.id::text = v_scene_id and s.status = 'completed'
    );
  elsif p_bucket_id = 'location-maps' then
    if coalesce(array_length(v_folders, 1), 0) <> 2
      or v_folders[1] <> 'locations' then
      return false;
    end if;
    return not exists (
      select 1
      from public.location_maps m
      where m.storage_path = p_name
        and (
          exists (
            select 1 from public.scenes s
            where s.location_id = m.location_id and s.status = 'active'
          )
          or exists (
            select 1 from public.scenes s
            where s.selected_map_id = m.id and s.status = 'ready'
          )
        )
    ) and not public.is_history_map(p_name);
  elsif p_bucket_id = 'location-backgrounds' then
    return coalesce(array_length(v_folders, 1), 0) = 2
      and v_folders[1] = 'locations'
      and not exists (select 1 from public.location_materials m where m.background_path = p_name);
  elsif p_bucket_id = 'world-images' then
    return coalesce(array_length(v_folders, 1), 0) = 2
      and v_folders[1] = 'articles'
      and not exists (select 1 from public.world_articles a where a.image_path = p_name);
  elsif p_bucket_id = 'portraits' then
    if coalesce(array_length(v_folders, 1), 0) <> 1
      or v_folders[1] <> 'npcs' then
      return false;
    end if;
    v_filename := storage.filename(p_name);
    if length(v_filename) < 37 or substring(v_filename from 37 for 1) not in ('-', '.') then
      return false;
    end if;
    v_npc_id := left(v_filename, 36);
    -- A finished scene keeps its own copy of the NPC, portrait path included
    return not exists (
      select 1
      from public.npcs n
      join public.scene_npcs sn on sn.npc_id = n.id
      join public.scenes s on s.id = sn.scene_id
      where n.id::text = v_npc_id
        and n.portrait_path = p_name
        and s.status in ('ready', 'active')
    ) and not public.is_history_portrait(p_name);
  end if;

  return false;
end;
$$;

REVOKE ALL ON FUNCTION public.can_delete_questroom_asset(p_bucket_id text, p_name text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.can_delete_questroom_asset(p_bucket_id text, p_name text) TO anon;
GRANT ALL ON FUNCTION public.can_delete_questroom_asset(p_bucket_id text, p_name text) TO authenticated;

-- Only the master adds files, and only where a row of the bucket's kind can use them
CREATE FUNCTION public.can_insert_questroom_asset(p_bucket_id text, p_name text) RETURNS boolean
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'storage'
    AS $$
declare
  v_folders text[] := storage.foldername(p_name);
begin
  if auth.role() is distinct from 'authenticated' then
    return false;
  end if;

  if not public.is_master() then
    return false;
  end if;

  if p_bucket_id = 'scene-photos' then
    return coalesce(array_length(v_folders, 1), 0) = 2
      and v_folders[1] = 'scenes'
      and storage.filename(p_name) <> ''
      and exists (
        select 1 from public.scenes s
        where s.id::text = v_folders[2] and s.status in ('ready', 'active')
      );
  elsif p_bucket_id in ('location-maps', 'location-backgrounds') then
    return coalesce(array_length(v_folders, 1), 0) = 2
      and v_folders[1] = 'locations'
      and storage.filename(p_name) <> ''
      and exists (
        select 1 from public.locations l where l.id::text = v_folders[2]
      );
  elsif p_bucket_id = 'world-images' then
    return coalesce(array_length(v_folders, 1), 0) = 2
      and v_folders[1] = 'articles'
      and storage.filename(p_name) <> ''
      and exists (
        select 1 from public.world_articles a where a.id::text = v_folders[2]
      );
  elsif p_bucket_id = 'portraits' then
    return coalesce(array_length(v_folders, 1), 0) = 1
      and v_folders[1] = 'npcs'
      and storage.filename(p_name) <> '';
  end if;

  return false;
end;
$$;

REVOKE ALL ON FUNCTION public.can_insert_questroom_asset(p_bucket_id text, p_name text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.can_insert_questroom_asset(p_bucket_id text, p_name text) TO anon;
GRANT ALL ON FUNCTION public.can_insert_questroom_asset(p_bucket_id text, p_name text) TO authenticated;

-- Security definer: players read neither npcs nor hidden dossiers, and the policies need the flag
CREATE FUNCTION public.can_read_dossier(p_dossier_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
  select public.is_master() or (public.current_profile_id() is not null and exists (
    select from public.character_dossiers d left join public.npcs n on n.id = d.npc_id
    where d.id = p_dossier_id and (d.npc_id is null or n.revealed) and not public.is_archived_profile(d.profile_id)
  ));
$$;

REVOKE ALL ON FUNCTION public.can_read_dossier(p_dossier_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.can_read_dossier(p_dossier_id uuid) TO authenticated;

-- Pictures of Storage follow the rows that show them. An account without an active profile is refused at once,
-- whatever the bucket. A player reads an NPC portrait only where the site shows it: an open dossier, the active scene
-- (not in ambush) or the player's own phone book.
CREATE FUNCTION public.can_read_questroom_asset(p_bucket_id text, p_name text) RETURNS boolean
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'storage'
    AS $$
begin
  if auth.role() is distinct from 'authenticated' or public.current_profile_id() is null then
    return false;
  end if;

  if public.is_master() then
    -- Upload is INSERT ... RETURNING, which needs SELECT before the DB row exists. Deleting needs SELECT too,
    -- after the row and the location or scene of the file are gone.
    if public.can_insert_questroom_asset(p_bucket_id, p_name) or public.can_delete_questroom_asset(p_bucket_id, p_name) then
      return true;
    end if;

    if p_bucket_id = 'scene-photos' then
      return exists (
        select 1 from public.scene_photos p where p.storage_path = p_name
      );
    elsif p_bucket_id = 'location-maps' then
      return exists (
        select 1 from public.location_maps m where m.storage_path = p_name
      ) or public.is_history_map(p_name);
    elsif p_bucket_id = 'location-backgrounds' then
      return exists (
        select 1 from public.location_materials m where m.background_path = p_name
      );
    elsif p_bucket_id = 'world-images' then
      return exists (
        select 1 from public.world_articles a where a.image_path = p_name
      );
    elsif p_bucket_id = 'portraits' then
      return exists (
        select 1 from public.npcs n where n.portrait_path = p_name
      ) or exists (
        select 1 from public.characters c where c.portrait_path = p_name
      ) or public.is_history_portrait(p_name);
    end if;
    return false;
  end if;

  if p_bucket_id = 'scene-photos' then
    return exists (
      select 1
      from public.scene_photos p
      join public.scenes s on s.id = p.scene_id
      where p.storage_path = p_name
        and p.hidden = false
        and s.status = 'active'
    );
  elsif p_bucket_id = 'location-maps' then
    return exists (
      select 1 from public.location_maps m
      where m.storage_path = p_name and public.can_see_location_map(m.id)
    );
  elsif p_bucket_id = 'location-backgrounds' then
    return exists (
      select 1 from public.location_materials m
      where m.background_path = p_name and public.is_location_open(m.location_id)
    );
  elsif p_bucket_id = 'world-images' then
    return public.current_profile_id() is not null and exists (
      select 1 from public.world_articles a where a.image_path = p_name and a.is_open_to_players
    );
  elsif p_bucket_id = 'portraits' then
    return public.current_profile_id() is not null and (
      exists (select 1 from public.characters c where c.portrait_path = p_name)
      or exists (
        select 1 from public.npcs n
        where n.portrait_path = p_name and (
          n.revealed
          or exists (
            select 1 from public.scene_npcs sn
            where sn.npc_id = n.id and public.can_see_scene_npc(sn.scene_id, sn.npc_id)
          )
          or exists (
            select 1 from public.phone_contacts pc
            where pc.npc_id = n.id and pc.in_book and pc.profile_id = public.current_profile_id()
          )
        )
      )
    );
  end if;
  return false;
end;
$$;

REVOKE ALL ON FUNCTION public.can_read_questroom_asset(p_bucket_id text, p_name text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.can_read_questroom_asset(p_bucket_id text, p_name text) TO anon;
GRANT ALL ON FUNCTION public.can_read_questroom_asset(p_bucket_id text, p_name text) TO authenticated;

-- The map on the table, or an open map of an open location. A map hidden on the table is closed in both cases.
-- The row and the file of a map follow the same rule.
CREATE FUNCTION public.can_see_location_map(p_map_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
  select public.current_profile_id() is not null and exists (
    select from public.location_maps m
    left join public.scenes s on s.status = 'active' and s.selected_map_id = m.id
    where m.id = p_map_id
      and (s.id is not null or (m.is_open_to_players and public.is_location_open(m.location_id)))
      and not coalesce(s.map_hidden, false)
  );
$$;

REVOKE ALL ON FUNCTION public.can_see_location_map(p_map_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.can_see_location_map(p_map_id uuid) TO authenticated;

-- For a player an NPC in ambush gives the same answer as an NPC that is not in the scene
CREATE FUNCTION public.can_see_scene_npc(p_scene_id uuid, p_npc_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
  select public.is_master() or (public.current_profile_id() is not null and exists (
    select from public.scene_npcs sn join public.scenes s on s.id = sn.scene_id
    where sn.scene_id = p_scene_id and sn.npc_id = p_npc_id and s.status = 'active'
      and not exists (select from public.scene_npc_ambush a where a.scene_id = sn.scene_id and a.npc_id = sn.npc_id)
  ));
$$;

REVOKE ALL ON FUNCTION public.can_see_scene_npc(p_scene_id uuid, p_npc_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.can_see_scene_npc(p_scene_id uuid, p_npc_id uuid) TO authenticated;

-- An NPC needs a full name or an alias. The save RPCs check the pair themselves and put the id
-- of the NPC whose alias they are about to store in questroom.npc_with_alias: on insert the
-- dossier row does not exist yet. They clear it before returning.
CREATE FUNCTION public.check_npc_name() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
begin
  if btrim(new.name) = '' and coalesce(current_setting('questroom.npc_with_alias', true), '') <> new.id::text
    and not exists (select from public.character_dossiers d where d.npc_id = new.id and btrim(d.alias) <> '') then
    raise exception 'Missing character name' using errcode = '23514';
  end if;
  return new;
end;
$$;

REVOKE ALL ON FUNCTION public.check_npc_name() FROM PUBLIC;

CREATE FUNCTION public.check_player_form(p_id text, p_name text, p_icon text, p_icon_svg text) RETURNS void
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
declare
  v_name text := replace(lower(p_name), 'ё', 'е');
  v_archived boolean;
begin
  if v_name in ('мастер', 'аноним') then raise exception 'PLAYER_NAME_TAKEN'; end if;
  select archived_at is not null into v_archived from public.profiles
    where id <> p_id and replace(lower(name), 'ё', 'е') = v_name;
  if v_archived then raise exception 'PLAYER_NAME_REMOVED'; end if;
  if not v_archived then raise exception 'PLAYER_NAME_TAKEN'; end if;
  if num_nonnulls(p_icon, p_icon_svg) <> 1 then
    raise exception 'A player has one icon' using errcode = '22023';
  end if;
  if exists (select from public.profiles where id <> p_id and archived_at is null and icon = p_icon) then
    raise exception 'PLAYER_ICON_TAKEN';
  end if;
end;
$$;

REVOKE ALL ON FUNCTION public.check_player_form(p_id text, p_name text, p_icon text, p_icon_svg text) FROM PUBLIC;

CREATE FUNCTION public.check_player_seat() RETURNS void
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
begin
  if (select count(*) from public.profiles where id <> 'master' and archived_at is null) >= 8 then
    raise exception 'PLAYERS_FULL';
  end if;
end;
$$;

REVOKE ALL ON FUNCTION public.check_player_seat() FROM PUBLIC;

-- A finished scene shows nothing, and neither does the same scene restored from history
CREATE FUNCTION public.clear_shown_photo() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
begin
  new.shown_photo_id := null;
  new.shown_photo_at := null;
  return new;
end;
$$;

REVOKE ALL ON FUNCTION public.clear_shown_photo() FROM PUBLIC;

-- The snapshot is a copy: history does not depend on what happens to the NPCs, the location and the maps later.
-- It keeps the alias too, because an NPC without a full name is shown by it.
CREATE FUNCTION public.complete_active_scene() RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
declare
  v_state public.table_state%rowtype;
  v_scene public.scenes%rowtype;
  v_master_notes text;
  v_location jsonb;
  v_map jsonb;
  v_photos jsonb;
  v_npcs jsonb;
  v_snapshot jsonb;
begin
  if not public.is_master() then
    raise exception 'Only the master can complete a scene' using errcode = '42501';
  end if;

  select * into v_state
  from public.table_state
  where id = 1
  for update;

  if v_state.active_scene_id is null then
    raise exception 'There is no active scene on the table' using errcode = '55000';
  end if;

  select * into v_scene
  from public.scenes
  where id = v_state.active_scene_id and status = 'active'
  for update;

  if not found then
    raise exception 'Active scene state is inconsistent' using errcode = '55000';
  end if;

  select to_jsonb(l) into v_location
  from public.locations l where l.id = v_scene.location_id;

  select to_jsonb(m) into v_map
  from public.location_maps m
  where m.id = coalesce(v_state.active_map_id, v_scene.selected_map_id);

  select coalesce(jsonb_agg(to_jsonb(p) order by p.sort_order, p.id), '[]'::jsonb)
  into v_photos
  from public.scene_photos p
  where p.scene_id = v_scene.id;

  select coalesce(
    jsonb_agg(
      jsonb_build_object('npc_id', n.id, 'npc', to_jsonb(n) || jsonb_build_object('alias', public.alias(n)))
      order by coalesce(nullif(n.name, ''), public.alias(n)), n.id
    ),
    '[]'::jsonb
  )
  into v_npcs
  from public.scene_npcs sn
  join public.npcs n on n.id = sn.npc_id
  where sn.scene_id = v_scene.id;

  select content into v_master_notes
  from public.scene_master_notes
  where scene_id = v_scene.id;

  v_snapshot := jsonb_build_object(
    'scene', to_jsonb(v_scene) || jsonb_build_object(
      'status', 'completed',
      'completed_at', now(),
      'selected_map_id', coalesce(v_state.active_map_id, v_scene.selected_map_id),
      'scene_line_text', v_state.scene_line_text
    ),
    'location', v_location,
    'selected_map', v_map,
    'scene_line_text', v_state.scene_line_text,
    'photos', v_photos,
    'npcs', v_npcs,
    'master_notes', coalesce(v_master_notes, '')
  );

  insert into public.scene_history_snapshots (scene_id, snapshot)
  values (v_scene.id, v_snapshot)
  on conflict (scene_id) do update
  set snapshot = excluded.snapshot,
      created_at = now();

  update public.scenes
  set status = 'completed',
      completed_at = now(),
      selected_map_id = coalesce(v_state.active_map_id, v_scene.selected_map_id),
      scene_line_text = v_state.scene_line_text
  where id = v_scene.id;

  update public.table_state
  set active_scene_id = null,
      active_map_id = null,
      scene_line_text = ''
  where id = 1;

  return v_scene.id;
end;
$$;

REVOKE ALL ON FUNCTION public.complete_active_scene() FROM PUBLIC;
GRANT ALL ON FUNCTION public.complete_active_scene() TO authenticated;

-- A new ready scene with everything but the photos: files of Storage cannot be copied in a transaction, so the site
-- does it afterwards. Returns the new scene and what has been deleted since a completed one ended.
CREATE FUNCTION public.copy_scene(p_scene_id uuid, p_location_id uuid DEFAULT NULL::uuid) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $_$
declare
  v_scene public.scenes;
  v_snapshot jsonb;
  v_location_id uuid;
  v_map_id uuid;
  v_missing_map text;
  v_missing_npcs jsonb := '[]'::jsonb;
  v_base text;
  v_title text;
  v_number integer := 1;
  v_new_id uuid;
begin
  if not public.is_master() then
    raise exception 'Only the master copies scenes' using errcode = '42501';
  end if;
  select * into v_scene from public.scenes where id = p_scene_id for update;
  if not found then raise exception 'Scene not found' using errcode = 'P0002'; end if;
  if v_scene.status = 'active' then
    raise exception 'An active scene cannot be copied' using errcode = '55000';
  end if;
  if v_scene.status = 'completed' then
    select snapshot into v_snapshot from public.scene_history_snapshots where scene_id = p_scene_id;
    if not found then raise exception 'Scene history snapshot is missing' using errcode = '55000'; end if;
  end if;

  if v_scene.location_id is null then
    select id into v_location_id from public.locations where id = p_location_id;
    if not found then raise exception 'Choose a location for the copy' using errcode = '55000'; end if;
  elsif p_location_id is not null then
    raise exception 'The scene still has its location' using errcode = '55000';
  else
    v_location_id := v_scene.location_id;
  end if;

  if v_snapshot is null then
    v_map_id := v_scene.selected_map_id;
  else
    select id into v_map_id from public.location_maps
    where id = nullif(v_snapshot #>> '{selected_map,id}', '')::uuid and location_id = v_location_id;
    if v_map_id is null then v_missing_map := v_snapshot #>> '{selected_map,label}'; end if;
  end if;

  -- A copy of «Имя (копия)» is «Имя (копия 2)»
  v_base := regexp_replace(v_scene.title, ' \(копия( \d+)?\)$', '');
  v_title := v_base || ' (копия)';
  while exists (select from public.scenes where title = v_title) loop
    v_number := v_number + 1;
    v_title := v_base || ' (копия ' || v_number || ')';
  end loop;

  insert into public.scenes (title, location_id, selected_map_id, map_hidden, scene_line_text)
  values (
    v_title, v_location_id, v_map_id, v_scene.map_hidden,
    coalesce(v_snapshot ->> 'scene_line_text', v_scene.scene_line_text)
  ) returning id into v_new_id;

  insert into public.scene_master_notes (scene_id, content)
  select v_new_id, coalesce(
    v_snapshot ->> 'master_notes', (select content from public.scene_master_notes where scene_id = p_scene_id), ''
  );

  if v_snapshot is null then
    insert into public.scene_npcs (scene_id, npc_id)
    select v_new_id, npc_id from public.scene_npcs where scene_id = p_scene_id;
  else
    insert into public.scene_npcs (scene_id, npc_id)
    select v_new_id, n.id from jsonb_array_elements(v_snapshot -> 'npcs') item
    join public.npcs n on n.id = (item ->> 'npc_id')::uuid;
    select coalesce(jsonb_agg(coalesce(nullif(btrim(item #>> '{npc,name}'), ''), item #>> '{npc,alias}', '')), '[]'::jsonb)
    into v_missing_npcs
    from jsonb_array_elements(v_snapshot -> 'npcs') item
    where not exists (select from public.npcs n where n.id = (item ->> 'npc_id')::uuid);
  end if;
  insert into public.scene_npc_ambush (scene_id, npc_id)
  select v_new_id, a.npc_id from public.scene_npc_ambush a
  join public.scene_npcs sn on sn.scene_id = v_new_id and sn.npc_id = a.npc_id
  where a.scene_id = p_scene_id;

  return jsonb_build_object('scene_id', v_new_id, 'missing_map', v_missing_map, 'missing_npcs', v_missing_npcs);
end;
$_$;

REVOKE ALL ON FUNCTION public.copy_scene(p_scene_id uuid, p_location_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.copy_scene(p_scene_id uuid, p_location_id uuid) TO authenticated;

-- The Auth user with the login <id>@questroom.local exists by now: the Edge Function manage-players creates it
CREATE FUNCTION public.create_player(p_id text, p_name text, p_after text, p_icon text, p_icon_svg text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $_$
declare
  v_email text := p_id || '@questroom.local';
  v_user uuid;
begin
  perform public.lock_player_list();
  if p_id is null or p_id !~ '^player_[a-z0-9]{12}$' then
    raise exception 'Unexpected player id' using errcode = '22023';
  end if;
  perform public.check_player_seat();
  perform public.check_player_form(p_id, p_name, p_icon, p_icon_svg);
  select id into v_user from auth.users where email = v_email;
  if v_user is null then raise exception 'The player has no Auth user' using errcode = '22023'; end if;
  insert into public.profiles (id, name, email, auth_user_id, icon, icon_svg, position)
    values (p_id, p_name, v_email, v_user, p_icon, p_icon_svg, (select max(position) + 1 from public.profiles));
  perform public.place_player(p_id, p_after);
  insert into public.character_refresh (recipient) values (p_id);
  insert into public.phone_refresh (recipient) values (p_id);
  -- No full name yet: until it is filled in, the character goes by the name of the player, kept as the alias
  insert into public.characters (profile_id, name) values (p_id, '');
  update public.character_dossiers set alias = p_name where profile_id = p_id;
end;
$_$;

REVOKE ALL ON FUNCTION public.create_player(p_id text, p_name text, p_after text, p_icon text, p_icon_svg text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.create_player(p_id text, p_name text, p_after text, p_icon text, p_icon_svg text) TO authenticated;

-- Null for a guest and for a player removed from the game: every other right depends on this function
CREATE FUNCTION public.current_profile_id() RETURNS text
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
  select id
  from public.profiles
  where auth_user_id = (select auth.uid()) and archived_at is null
  limit 1;
$$;

REVOKE ALL ON FUNCTION public.current_profile_id() FROM PUBLIC;
GRANT ALL ON FUNCTION public.current_profile_id() TO authenticated;

-- The same limit as for public rolls
CREATE FUNCTION public.delete_old_hidden_rolls() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
begin
  delete from public.hidden_rolls
  where id in (select id from public.hidden_rolls order by created_at desc, id desc offset 30);
  return null;
end;
$$;

REVOKE ALL ON FUNCTION public.delete_old_hidden_rolls() FROM PUBLIC;

-- The table shows only the latest 30 rolls (ROLL_LOG_LIMIT in src/lib/repositories/game-table.ts),
-- so every insert deletes the older ones. Players have no delete right on rolls: the function runs as its owner.
CREATE FUNCTION public.delete_old_rolls() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
begin
  delete from public.rolls
  where id in (
    select id
    from public.rolls
    order by created_at desc, id desc
    offset 30
  );
  return null;
end;
$$;

REVOKE ALL ON FUNCTION public.delete_old_rolls() FROM PUBLIC;

CREATE FUNCTION public.delete_phone_message(p_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
begin
  if not public.is_master() then
    raise exception 'Only the master deletes messages' using errcode = '42501';
  end if;
  if exists (select from public.phone_messages where id = p_id and sender_profile_id is not null) then
    raise exception 'Players'' messages cannot be deleted' using errcode = '42501';
  end if;
  delete from public.phone_messages where id = p_id;
end;
$$;

REVOKE ALL ON FUNCTION public.delete_phone_message(p_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.delete_phone_message(p_id uuid) TO authenticated;

CREATE FUNCTION public.delete_scene(p_scene_id uuid) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
declare
  v_state public.table_state%rowtype;
  v_scene public.scenes%rowtype;
begin
  if not public.is_master() then
    raise exception 'Only the master can delete a scene' using errcode = '42501';
  end if;

  select * into v_state
  from public.table_state
  where id = 1
  for update;

  select * into v_scene
  from public.scenes
  where id = p_scene_id
  for update;

  if not found then
    raise exception 'Scene not found' using errcode = 'P0002';
  end if;

  if v_scene.status = 'active' or v_state.active_scene_id = p_scene_id then
    raise exception 'An active scene cannot be deleted' using errcode = '55000';
  end if;

  delete from public.scenes where id = p_scene_id;
  return p_scene_id;
end;
$$;

REVOKE ALL ON FUNCTION public.delete_scene(p_scene_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.delete_scene(p_scene_id uuid) TO authenticated;

-- What the caller may know about a side of the conversation. An NPC outside the book keeps the player's own name for it,
-- and the master looking into a player's phone (only then p_book is set for the master) gets what the player sees
-- plus real_name.
CREATE FUNCTION public.describe_phone_party(p_profile_id text, p_npc_id uuid, p_book text) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
declare
  v_contact public.phone_contacts;
  v_master boolean := public.is_master();
  v_result jsonb;
begin
  if p_profile_id is not null then
    select jsonb_build_object(
      'key', 'player:' || p_profile_id, 'kind', 'player',
      'name', coalesce(nullif(btrim(c.name), ''), nullif(btrim(d.alias), ''), ''),
      'occupation', coalesce(c.occupation, ''), 'portrait_path', c.portrait_path)
    into v_result
    from (select 1) one
    left join public.characters c on c.profile_id = p_profile_id
    left join public.character_dossiers d on d.profile_id = p_profile_id;
    return v_result;
  end if;
  if p_npc_id is null then
    return jsonb_build_object('key', 'anon', 'kind', 'anon', 'name', '', 'occupation', '', 'portrait_path', null);
  end if;

  select * into v_contact from public.phone_contacts c where c.profile_id = p_book and c.npc_id = p_npc_id;
  if not v_master and not coalesce(v_contact.in_book, false) then
    return jsonb_build_object('key', 'contact:' || v_contact.id, 'kind', 'unknown',
      'name', v_contact.label, 'occupation', '', 'portrait_path', null, 'number', v_contact.number);
  end if;
  select jsonb_build_object(
    'key', case when v_master then 'npc:' || n.id else 'contact:' || v_contact.id end, 'kind', 'npc',
    'name', coalesce(nullif(btrim(n.name), ''), nullif(btrim(d.alias), ''), ''),
    'occupation', n.occupation, 'portrait_path', n.portrait_path)
  into v_result
  from public.npcs n left join public.character_dossiers d on d.npc_id = n.id
  where n.id = p_npc_id;
  if v_master and p_book is not null and not coalesce(v_contact.in_book, false) then
    return jsonb_build_object('key', v_result -> 'key', 'kind', 'unknown', 'name', coalesce(v_contact.label, ''),
      'occupation', '', 'portrait_path', null, 'number', v_contact.number, 'real_name', v_result -> 'name');
  end if;
  return v_result;
end;
$$;

REVOKE ALL ON FUNCTION public.describe_phone_party(p_profile_id text, p_npc_id uuid, p_book text) FROM PUBLIC;

-- An access token lives up to an hour more, but it cannot be renewed, and the site checks the session at the signal
CREATE FUNCTION public.drop_player_sessions(p_id text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
begin
  delete from auth.sessions where user_id = (select auth_user_id from public.profiles where id = p_id and id <> 'master');
end;
$$;

REVOKE ALL ON FUNCTION public.drop_player_sessions(p_id text) FROM PUBLIC;

-- After a new password. The signal makes the open sites of the player check their session and leave at once.
CREATE FUNCTION public.end_player_sessions(p_id text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
begin
  perform public.lock_player_list();
  perform public.drop_player_sessions(p_id);
  update public.profile_list_refresh set revision = gen_random_uuid() where id = 1;
end;
$$;

REVOKE ALL ON FUNCTION public.end_player_sessions(p_id text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.end_player_sessions(p_id text) TO authenticated;

-- An NPC taken off the table leaves the maps and the ambush. Not in a completed scene: restore_scene deletes
-- and writes scene_npcs anew, and the places must survive it.
CREATE FUNCTION public.forget_scene_npc() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
begin
  if exists (select from public.scenes where id = old.scene_id and status in ('ready', 'active')) then
    delete from public.map_tokens where scene_id = old.scene_id and npc_id = old.npc_id;
    delete from public.scene_npc_ambush where scene_id = old.scene_id and npc_id = old.npc_id;
  end if;
  return null;
end;
$$;

REVOKE ALL ON FUNCTION public.forget_scene_npc() FROM PUBLIC;

-- null (an NPC, the anonym) is not archived
CREATE FUNCTION public.is_archived_profile(p_profile_id text) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
  select exists (select from public.profiles where id = p_profile_id and archived_at is not null);
$$;

REVOKE ALL ON FUNCTION public.is_archived_profile(p_profile_id text) FROM PUBLIC;

-- Security definer: a player may not read character_secret_readers, even their own rows
CREATE FUNCTION public.is_character_secret_reader(p_secret_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
  select exists (
    select 1 from public.character_secret_readers r
    where r.secret_id = p_secret_id and r.profile_id = public.current_profile_id()
  );
$$;

REVOKE ALL ON FUNCTION public.is_character_secret_reader(p_secret_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.is_character_secret_reader(p_secret_id uuid) TO authenticated;

-- A map that a history snapshot shows: the file stays readable to the master and is not deleted
CREATE FUNCTION public.is_history_map(p_name text) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
  select exists (
    select from public.scene_history_snapshots h where h.snapshot #>> '{selected_map,storage_path}' = p_name
  );
$$;

REVOKE ALL ON FUNCTION public.is_history_map(p_name text) FROM PUBLIC;

-- A portrait that a history snapshot shows: the file stays readable to the master and is not deleted
CREATE FUNCTION public.is_history_portrait(p_name text) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
  select exists (
    select 1
    from public.scene_history_snapshots h,
      jsonb_array_elements(h.snapshot -> 'npcs') item
    where item #>> '{npc,portrait_path}' = p_name
  );
$$;

REVOKE ALL ON FUNCTION public.is_history_portrait(p_name text) FROM PUBLIC;

CREATE FUNCTION public.is_location_open(p_location_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
  select public.current_profile_id() is not null and exists (
    select from public.location_materials m where m.location_id = p_location_id and m.is_open_to_players
  );
$$;

REVOKE ALL ON FUNCTION public.is_location_open(p_location_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.is_location_open(p_location_id uuid) TO authenticated;

CREATE FUNCTION public.is_master() RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
  select exists (
    select 1
    from public.profiles
    where auth_user_id = (select auth.uid())
      and id = 'master'
  );
$$;

REVOKE ALL ON FUNCTION public.is_master() FROM PUBLIC;
GRANT ALL ON FUNCTION public.is_master() TO authenticated;

-- The buckets of the site in one place: the policies on storage.objects ask this function.
-- Policies for every role call it, and it tells nothing: execute stays public.
CREATE FUNCTION public.is_questroom_bucket(p_bucket_id text) RETURNS boolean
    LANGUAGE sql IMMUTABLE
    SET search_path TO 'pg_catalog'
    AS $$
  select p_bucket_id in ('scene-photos', 'location-maps', 'portraits', 'location-backgrounds', 'world-images');
$$;

-- in_scene means "blocks deletion": a ready or active scene. A player gets no hidden NPCs, not even as an id among
-- the relations. Removed players are left out everywhere, for the master too.
CREATE FUNCTION public.list_character_dossiers() RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',d.id,'npc_id',d.npc_id,'profile_id',d.profile_id,
    'name',coalesce(n.name,c.name),
    'alias',d.alias,'occupation',coalesce(n.occupation,c.occupation),'portrait_path',coalesce(n.portrait_path,c.portrait_path),
    'age',d.age,'status',d.status,'role_description',d.role_description,'biography',d.biography,
    'revealed',coalesce(n.revealed,true),
    'in_scene',public.is_master() and exists(select from public.scene_npcs sn join public.scenes s on s.id=sn.scene_id
      where sn.npc_id=d.npc_id and s.status in ('ready','active')),
    'relations',array(select x.other from (
      select case when r.first_id=d.id then r.second_id else r.first_id end as other
      from public.character_relations r where d.id in (r.first_id,r.second_id)) x
      where public.can_read_dossier(x.other) and not exists (
        select from public.character_dossiers o where o.id=x.other and public.is_archived_profile(o.profile_id)))
  )), '[]'::jsonb)
  from public.character_dossiers d left join public.npcs n on n.id=d.npc_id
  left join public.characters c on c.profile_id=d.profile_id
  where public.can_read_dossier(d.id) and not public.is_archived_profile(d.profile_id);
$$;

REVOKE ALL ON FUNCTION public.list_character_dossiers() FROM PUBLIC;
GRANT ALL ON FUNCTION public.list_character_dossiers() TO authenticated;

-- The phone book of a player: the other players, the anonym, the master's NPCs and the numbers the player saved.
-- For the anonym and the NPCs: the players. Removed players are left out.
CREATE FUNCTION public.list_phone_contacts(p_self text) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
declare
  v_self record;
begin
  select * into v_self from public.resolve_phone_self(p_self, false);
  return (
    select coalesce(jsonb_agg(party), '[]'::jsonb) from (
      select public.describe_phone_party(p.id, null, null) as party
      from public.profiles p where p.id <> 'master' and p.archived_at is null and p.id is distinct from v_self.profile_id
      union all
      select public.describe_phone_party(null, null, null) where v_self.profile_id is not null
      union all
      select public.describe_phone_party(null, c.npc_id, c.profile_id)
      from public.phone_contacts c where c.profile_id = v_self.profile_id and (c.in_book or c.label <> '')
    ) parties
  );
end;
$$;

REVOKE ALL ON FUNCTION public.list_phone_contacts(p_self text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.list_phone_contacts(p_self text) TO authenticated;

-- The newest p_limit messages, oldest first. locked: why the caller cannot write here (null: can).
CREATE FUNCTION public.list_phone_messages(p_self text, p_peer text, p_limit integer DEFAULT 50) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
declare
  v_self record;
  v_peer record;
  v_limit integer := greatest(coalesce(p_limit, 50), 1);
begin
  select * into v_self from public.resolve_phone_self(p_self, false);
  select * into v_peer from public.resolve_phone_party(p_peer);
  if v_self.profile_id is null and v_peer.profile_id is null then
    raise exception 'One side must be a player' using errcode = '22023';
  end if;
  return (
    with latest as (
      select m.*, row_number() over (order by m.created_at desc, m.id desc) as place
      from public.phone_conversation(v_self.profile_id, v_self.npc_id, v_peer.profile_id, v_peer.npc_id) m
      order by m.created_at desc, m.id desc
      limit v_limit + 1
    )
    select jsonb_build_object(
      'self', public.describe_phone_party(v_self.profile_id, v_self.npc_id, null),
      'peer', public.describe_phone_party(v_peer.profile_id, v_peer.npc_id, v_self.profile_id),
      'locked', case
        when v_self.profile_id is null then public.phone_lock_reason(null, v_peer.profile_id, null)
        when public.is_master() then 'view'
        else public.phone_lock_reason(v_self.profile_id, v_peer.profile_id, v_peer.npc_id)
      end,
      'has_more', count(*) > v_limit,
      'messages', coalesce(jsonb_agg(jsonb_build_object(
        'id', l.id, 'body', l.body, 'created_at', l.created_at,
        'outgoing', l.sender_profile_id is not distinct from v_self.profile_id
          and l.sender_npc_id is not distinct from v_self.npc_id
      ) order by l.created_at, l.id) filter (where l.place <= v_limit), '[]'::jsonb)
    ) from latest l
  );
end;
$$;

REVOKE ALL ON FUNCTION public.list_phone_messages(p_self text, p_peer text, p_limit integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.list_phone_messages(p_self text, p_peer text, p_limit integer) TO authenticated;

-- p_owner: 'player:<profile id>', 'npc:<id>' or 'master' (the anonym and all NPCs together).
-- unread is counted only in one's own phone: the master sees a player's phone without counters.
CREATE FUNCTION public.list_phone_threads(p_owner text) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
declare
  v_owner record;
  v_all boolean := p_owner = 'master' and public.is_master();
  v_viewing boolean := public.is_master() and p_owner like 'player:%';
begin
  if v_all then
    select null::text as profile_id, null::uuid as npc_id into v_owner;
  else
    select * into v_owner from public.resolve_phone_self(p_owner, false);
    if v_owner.profile_id is null and v_owner.npc_id is null then
      raise exception 'The anonym has no phone of its own' using errcode = '22023';
    end if;
  end if;

  return (
    with sided as (
      -- outgoing: sent by the owner's side
      select m.*, case when v_owner.profile_id is not null then m.sender_profile_id is not distinct from v_owner.profile_id
        else m.sender_profile_id is null end as outgoing
      from public.phone_messages m
      where case
        when v_all then m.sender_profile_id is null or m.recipient_profile_id is null
        when v_owner.profile_id is not null then v_owner.profile_id in (m.sender_profile_id, m.recipient_profile_id)
        else v_owner.npc_id in (m.sender_npc_id, m.recipient_npc_id)
      end
    ), pairs as (
      select s.id, s.body, s.created_at, s.outgoing, s.read_at,
        case when outgoing then sender_profile_id else recipient_profile_id end as self_profile,
        case when outgoing then sender_npc_id else recipient_npc_id end as self_npc,
        case when outgoing then recipient_profile_id else sender_profile_id end as peer_profile,
        case when outgoing then recipient_npc_id else sender_npc_id end as peer_npc
      from sided s
    ), threads as (
      select distinct on (self_profile, self_npc, peer_profile, peer_npc) p.*,
        count(*) filter (where not outgoing and read_at is null)
          over (partition by self_profile, self_npc, peer_profile, peer_npc) as unread
      from pairs p
      order by self_profile, self_npc, peer_profile, peer_npc, created_at desc, id desc
    )
    select coalesce(jsonb_agg(jsonb_build_object(
      'self', public.describe_phone_party(t.self_profile, t.self_npc, null),
      'peer', public.describe_phone_party(t.peer_profile, t.peer_npc, t.self_profile),
      'last', jsonb_build_object('id', t.id, 'body', t.body, 'created_at', t.created_at, 'outgoing', t.outgoing),
      'unread', case when v_viewing then 0 else t.unread end
    ) order by t.created_at desc, t.id desc), '[]'::jsonb)
    from threads t
  );
end;
$$;

REVOKE ALL ON FUNCTION public.list_phone_threads(p_owner text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.list_phone_threads(p_owner text) TO authenticated;

-- The NPCs on the table, without those in ambush. Players do not read npcs: a row would give away the name and the stats.
-- A hidden NPC shows its portrait, but not the name: the client writes «Неизвестный».
CREATE FUNCTION public.list_scene_npcs() RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', n.id,
    'name', case when n.revealed then coalesce(nullif(btrim(n.name), ''), public.alias(n)) else '' end,
    'portrait_path', n.portrait_path,
    'revealed', n.revealed
  )), '[]'::jsonb)
  from public.scenes s
  join public.scene_npcs sn on sn.scene_id = s.id
  join public.npcs n on n.id = sn.npc_id
  where s.status = 'active' and public.current_profile_id() is not null
    and not exists (select from public.scene_npc_ambush a where a.scene_id = s.id and a.npc_id = n.id);
$$;

REVOKE ALL ON FUNCTION public.list_scene_npcs() FROM PUBLIC;
GRANT ALL ON FUNCTION public.list_scene_npcs() TO authenticated;

-- For the counters and the notification. The master hears the anonym and the NPCs, not the players' own chats.
CREATE FUNCTION public.list_unread_phone_messages() RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
declare
  v_profile text := public.current_profile_id();
begin
  if v_profile is null then raise exception 'Not a participant' using errcode = '42501'; end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', m.id, 'created_at', m.created_at,
      'self', public.describe_phone_party(m.recipient_profile_id, m.recipient_npc_id, null),
      'peer', public.describe_phone_party(m.sender_profile_id, m.sender_npc_id, m.recipient_profile_id)
    ) order by m.created_at, m.id), '[]'::jsonb)
    from public.phone_messages m
    where m.read_at is null
      and case when v_profile = 'master' then m.recipient_profile_id is null else m.recipient_profile_id = v_profile end
  );
end;
$$;

REVOKE ALL ON FUNCTION public.list_unread_phone_messages() FROM PUBLIC;
GRANT ALL ON FUNCTION public.list_unread_phone_messages() TO authenticated;

-- One change of the list at a time: the limit, the icons and the places depend on all the players.
-- Refusals are told apart by the message, which the site turns into its own text.
CREATE FUNCTION public.lock_player_list() RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
begin
  if not public.is_master() then
    raise exception 'Only the master manages players' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtext('questroom.players'));
end;
$$;

REVOKE ALL ON FUNCTION public.lock_player_list() FROM PUBLIC;

-- Every way to change a stat is logged. The functions that change one pass the reason in questroom.stat_reason.
CREATE FUNCTION public.log_stat_change() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
begin
  -- The table only shows fresh changes
  delete from public.stat_changes where profile_id = new.profile_id and created_at < now() - interval '1 day';
  insert into public.stat_changes (profile_id, stat, delta, reason)
  select new.profile_id, change.stat, change.delta, coalesce(current_setting('questroom.stat_reason', true), '')
  from (values
    ('sleep', new.sleep - old.sleep), ('hunger', new.hunger - old.hunger),
    ('physical', new.physical - old.physical), ('mental', new.mental - old.mental)
  ) change(stat, delta)
  where change.delta <> 0;
  return null;
end;
$$;

REVOKE ALL ON FUNCTION public.log_stat_change() FROM PUBLIC;

-- Incoming messages up to the last one shown, inclusive: a newer one may already be on its way
CREATE FUNCTION public.mark_phone_thread_read(p_self text, p_peer text, p_last_at timestamp with time zone, p_last_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
declare
  v_self record;
  v_peer record;
begin
  select * into v_self from public.resolve_phone_self(p_self, true);
  select * into v_peer from public.resolve_phone_party(p_peer);
  update public.phone_messages m set read_at = now()
  where m.read_at is null
    and m.recipient_profile_id is not distinct from v_self.profile_id
    and m.recipient_npc_id is not distinct from v_self.npc_id
    and m.sender_profile_id is not distinct from v_peer.profile_id
    and m.sender_npc_id is not distinct from v_peer.npc_id
    and (m.created_at, m.id) <= (p_last_at, p_last_id);
end;
$$;

REVOKE ALL ON FUNCTION public.mark_phone_thread_read(p_self text, p_peer text, p_last_at timestamp with time zone, p_last_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.mark_phone_thread_read(p_self text, p_peer text, p_last_at timestamp with time zone, p_last_id uuid) TO authenticated;

-- Swaps a section with its neighbour: -1 is up, 1 is down. At the edge nothing changes.
CREATE FUNCTION public.move_rule_section(p_section_id uuid, p_direction integer) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
declare
  v_section public.rule_sections;
  v_neighbour public.rule_sections;
begin
  if not public.is_master() then
    raise exception 'Only the master moves rules' using errcode = '42501';
  end if;
  if p_direction is null or p_direction not in (-1, 1) then
    raise exception 'Wrong direction' using errcode = '22023';
  end if;
  -- Two fast presses must not read the same order
  perform pg_advisory_xact_lock(hashtext('rule_sections'));
  select * into v_section from public.rule_sections where id = p_section_id;
  if not found then raise exception 'Section not found' using errcode = 'P0002'; end if;
  select * into v_neighbour from public.rule_sections
  where (sort_order - v_section.sort_order) * p_direction > 0
  order by (sort_order - v_section.sort_order) * p_direction limit 1;
  if not found then return; end if;
  update public.rule_sections
  set sort_order = case id when v_section.id then v_neighbour.sort_order else v_section.sort_order end
  where id in (v_section.id, v_neighbour.id);
end;
$$;

REVOKE ALL ON FUNCTION public.move_rule_section(p_section_id uuid, p_direction integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.move_rule_section(p_section_id uuid, p_direction integer) TO authenticated;

-- Every message between two sides; one of them is always a player
CREATE FUNCTION public.phone_conversation(p_self_profile text, p_self_npc uuid, p_peer_profile text, p_peer_npc uuid) RETURNS SETOF public.phone_messages
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
  select m.* from public.phone_messages m
  where (m.recipient_profile_id = coalesce(p_self_profile, p_peer_profile)
      or m.sender_profile_id = coalesce(p_self_profile, p_peer_profile))
    and ((m.sender_profile_id is not distinct from p_self_profile
        and m.sender_npc_id is not distinct from p_self_npc
        and m.recipient_profile_id is not distinct from p_peer_profile
        and m.recipient_npc_id is not distinct from p_peer_npc)
      or (m.sender_profile_id is not distinct from p_peer_profile
        and m.sender_npc_id is not distinct from p_peer_npc
        and m.recipient_profile_id is not distinct from p_self_profile
        and m.recipient_npc_id is not distinct from p_self_npc));
$$;

REVOKE ALL ON FUNCTION public.phone_conversation(p_self_profile text, p_self_npc uuid, p_peer_profile text, p_peer_npc uuid) FROM PUBLIC;

-- Why a player cannot write to this side: null when they can. The one place with the «who may write to whom» table.
CREATE FUNCTION public.phone_lock_reason(p_player text, p_peer_profile text, p_peer_npc uuid) RETURNS text
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
declare
  v_contact public.phone_contacts;
begin
  if p_peer_profile is not null then
    return case
      when p_peer_profile = p_player then 'self'
      when public.is_archived_profile(p_peer_profile) then 'archived'
    end;
  end if;
  if p_peer_npc is null then return null; end if;
  select * into v_contact from public.phone_contacts c where c.profile_id = p_player and c.npc_id = p_peer_npc;
  if v_contact.in_book or v_contact.label <> '' then return null; end if;
  if exists (
    select from public.phone_messages m where m.recipient_profile_id = p_player and m.sender_npc_id = p_peer_npc
  ) then
    return null;
  end if;
  return case when v_contact.has_written then 'no-messages' else 'not-in-book' end;
end;
$$;

REVOKE ALL ON FUNCTION public.phone_lock_reason(p_player text, p_peer_profile text, p_peer_npc uuid) FROM PUBLIC;

-- Puts a token on the map everyone sees now or moves it. p_map_id is the map the participant sees:
-- if the master has just switched it, the token must not land on the new one.
CREATE FUNCTION public.place_map_token(p_map_id uuid, p_profile_id text, p_npc_id uuid, p_x real, p_y real) RETURNS public.map_tokens
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
declare
  v_scene public.scenes;
  v_token public.map_tokens;
begin
  if not public.is_master() and (p_npc_id is not null or p_profile_id is distinct from public.current_profile_id()) then
    raise exception 'A player moves only their own token' using errcode = '42501';
  end if;
  if public.is_archived_profile(p_profile_id) then
    raise exception 'The player is removed from the game' using errcode = '55000';
  end if;
  select * into v_scene from public.scenes
  where status = 'active' and selected_map_id = p_map_id and (public.is_master() or not map_hidden)
  for update;
  if not found then
    raise exception 'This map is not on the table' using errcode = '55000';
  end if;
  if p_npc_id is not null and not exists (
    select from public.scene_npcs where scene_id = v_scene.id and npc_id = p_npc_id
  ) then
    raise exception 'The NPC is not in the scene' using errcode = '55000';
  end if;
  update public.map_tokens set x = p_x, y = p_y
  where scene_id = v_scene.id and map_id = p_map_id
    and profile_id is not distinct from p_profile_id and npc_id is not distinct from p_npc_id
  returning * into v_token;
  if not found then
    insert into public.map_tokens (scene_id, map_id, profile_id, npc_id, x, y)
    values (v_scene.id, p_map_id, p_profile_id, p_npc_id, p_x, p_y)
    returning * into v_token;
  end if;
  return v_token;
end;
$$;

REVOKE ALL ON FUNCTION public.place_map_token(p_map_id uuid, p_profile_id text, p_npc_id uuid, p_x real, p_y real) FROM PUBLIC;
GRANT ALL ON FUNCTION public.place_map_token(p_map_id uuid, p_profile_id text, p_npc_id uuid, p_x real, p_y real) TO authenticated;

-- Puts a player right after another one. '' is the beginning; anyone who is not at the table is the end:
-- the other player may have been removed from another window.
CREATE FUNCTION public.place_player(p_id text, p_after text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
begin
  with places as (
    select id, (row_number() over (order by id <> 'master', place, id = p_id) - 1)::integer as position
    from (
      select id, case
        when id <> p_id then position
        when p_after = '' then -1
        else coalesce(
          (select position from public.profiles where id = p_after and id not in ('master', p_id) and archived_at is null),
          (select max(position) from public.profiles where id <> p_id)
        )
      end as place
      from public.profiles
    ) as wanted
  )
  update public.profiles as p set position = places.position
  from places where places.id = p.id and places.position <> p.position;
end;
$$;

REVOKE ALL ON FUNCTION public.place_player(p_id text, p_after text) FROM PUBLIC;

-- Whose user in Auth the Edge Function changes. Null for the master, so nothing here reaches the master's account.
CREATE FUNCTION public.player_auth_user(p_id text) RETURNS uuid
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
begin
  if not public.is_master() then
    raise exception 'Only the master manages players' using errcode = '42501';
  end if;
  return (select auth_user_id from public.profiles where id = p_id and id <> 'master');
end;
$$;

REVOKE ALL ON FUNCTION public.player_auth_user(p_id text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.player_auth_user(p_id text) TO authenticated;

-- The database sends the point itself: participants cannot write to the channel, so the author is always real
CREATE FUNCTION public.point_at_map(p_map_id uuid, p_point_id uuid, p_x real, p_y real) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
declare
  v_profile_id text := public.current_profile_id();
begin
  if v_profile_id is null then
    raise exception 'Only participants point at the map' using errcode = '42501';
  end if;
  if p_x is null or p_y is null or p_x not between 0 and 1 or p_y not between 0 and 1 then
    raise exception 'The point is outside the map' using errcode = '22023';
  end if;
  if not exists (
    select from public.scenes where status = 'active' and selected_map_id = p_map_id and not map_hidden
  ) then
    raise exception 'Players do not see this map' using errcode = '55000';
  end if;
  perform realtime.send(
    jsonb_build_object('point_id', p_point_id, 'map_id', p_map_id, 'profile_id', v_profile_id, 'x', p_x, 'y', p_y),
    'point', 'questroom-table-map', true
  );
end;
$$;

REVOKE ALL ON FUNCTION public.point_at_map(p_map_id uuid, p_point_id uuid, p_x real, p_y real) FROM PUBLIC;
GRANT ALL ON FUNCTION public.point_at_map(p_map_id uuid, p_point_id uuid, p_x real, p_y real) TO authenticated;

CREATE FUNCTION public.prevent_delete_active_map() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog', 'public'
    AS $$
begin
  if exists (
    select 1 from public.scenes s
    where s.location_id = old.location_id and s.status = 'active'
  ) then
    raise exception 'ACTIVE_SCENE_DEPENDENCY: Map belongs to the active scene location'
      using errcode = 'P0001';
  end if;
  return old;
end;
$$;

CREATE FUNCTION public.prevent_delete_active_npc() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog', 'public'
    AS $$
begin
  if exists (
    select 1 from public.scene_npcs sn
    join public.scenes s on s.id = sn.scene_id
    where sn.npc_id = old.id and s.status = 'active'
  ) then
    raise exception 'ACTIVE_SCENE_DEPENDENCY: NPC belongs to an active scene'
      using errcode = 'P0001';
  end if;
  return old;
end;
$$;

CREATE FUNCTION public.prevent_delete_active_photo() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog', 'public'
    AS $$
begin
  if exists (
    select 1 from public.scenes s
    where s.id = old.scene_id and s.status = 'active'
  ) then
    raise exception 'ACTIVE_SCENE_DEPENDENCY: Photo belongs to an active scene'
      using errcode = 'P0001';
  end if;
  return old;
end;
$$;

CREATE FUNCTION public.read_character_secrets(target uuid) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
  select coalesce(jsonb_agg(case when public.is_master() then
    jsonb_build_object('body',s.body,'visibility',s.visibility,'readers',
      array(select profile_id from public.character_secret_readers where secret_id=s.id order by profile_id))
    else jsonb_build_object('body',s.body) end order by s.position), '[]'::jsonb)
  from public.character_secrets s where s.dossier_id=target and public.can_read_dossier(target)
    and (public.is_master() or s.visibility='all' or (s.visibility='selected' and exists(
      select from public.character_secret_readers where secret_id=s.id and profile_id=public.current_profile_id())));
$$;

REVOKE ALL ON FUNCTION public.read_character_secrets(target uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.read_character_secrets(target uuid) TO authenticated;

-- Writes the caller's own roll. An open request gives the label and disappears; if the master has cancelled it while
-- the die was falling, the roll keeps the label it was thrown with.
CREATE FUNCTION public.record_roll(p_value integer, p_label text DEFAULT NULL::text, p_stat text DEFAULT NULL::text, p_request_id uuid DEFAULT NULL::uuid) RETURNS public.rolls
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
declare
  v_profile text := public.current_profile_id();
  v_label text := nullif(btrim(p_label), '');
  v_stat text := p_stat;
  v_stat_value smallint;
  v_request public.roll_requests;
  v_roll public.rolls;
begin
  if v_profile is null then
    raise exception 'Only a participant can roll' using errcode = '42501';
  end if;

  if p_request_id is not null then
    delete from public.roll_requests where id = p_request_id and profile_id = v_profile returning * into v_request;
    if v_request.id is not null then
      v_label := v_request.label;
      v_stat := v_request.stat;
    end if;
  end if;

  if v_stat is not null then
    if v_stat not in ('sleep', 'hunger', 'physical', 'mental') then
      raise exception 'Unknown stat' using errcode = '22023';
    end if;
    -- The master has no character: the value stays empty
    select case v_stat when 'sleep' then sleep when 'hunger' then hunger when 'physical' then physical else mental end
      into v_stat_value
      from public.characters where profile_id = v_profile;
  end if;

  insert into public.rolls (profile_id, value, label, stat_value)
    values (v_profile, p_value, v_label, v_stat_value) returning * into v_roll;
  return v_roll;
end;
$$;

REVOKE ALL ON FUNCTION public.record_roll(p_value integer, p_label text, p_stat text, p_request_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.record_roll(p_value integer, p_label text, p_stat text, p_request_id uuid) TO authenticated;

CREATE FUNCTION public.refresh_materials() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
begin
  update public.materials_refresh set revision = gen_random_uuid() where id = 1;
  return null;
end;
$$;

REVOKE ALL ON FUNCTION public.refresh_materials() FROM PUBLIC;

-- Contacts in the phones and the catalog hear about new players, names and places too: the server puts these lists together
CREATE FUNCTION public.refresh_profile_list() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
begin
  update public.profile_list_refresh set revision = gen_random_uuid() where id = 1;
  perform public.signal_phone(array(select recipient from public.phone_refresh));
  update public.character_refresh set revision = gen_random_uuid() where true;
  return null;
end;
$$;

REVOKE ALL ON FUNCTION public.refresh_profile_list() FROM PUBLIC;

-- History reads its snapshot. Ready and active scenes are still protected by the foreign keys.
CREATE FUNCTION public.release_location_from_history() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
begin
  update public.scenes set location_id = null, selected_map_id = null
  where location_id = old.id and status = 'completed';
  return old;
end;
$$;

REVOKE ALL ON FUNCTION public.release_location_from_history() FROM PUBLIC;

CREATE FUNCTION public.release_map_from_history() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
begin
  update public.scenes set selected_map_id = null where selected_map_id = old.id and status = 'completed';
  return old;
end;
$$;

REVOKE ALL ON FUNCTION public.release_map_from_history() FROM PUBLIC;

CREATE FUNCTION public.release_npc_from_history() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
begin
  delete from public.scene_npcs sn
  using public.scenes s
  where sn.npc_id = old.id and s.id = sn.scene_id and s.status = 'completed';
  return old;
end;
$$;

REVOKE ALL ON FUNCTION public.release_npc_from_history() FROM PUBLIC;

CREATE FUNCTION public.request_rolls(p_profile_ids text[], p_label text, p_stat text DEFAULT NULL::text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
begin
  if not public.is_master() then
    raise exception 'Only the master can request a roll' using errcode = '42501';
  end if;
  -- A new row and a new id: a die thrown for the old request must not close the new one
  delete from public.roll_requests where profile_id = any (p_profile_ids);
  insert into public.roll_requests (profile_id, label, stat)
    select id, btrim(p_label), p_stat from public.profiles where id = any (p_profile_ids) and id <> 'master' and archived_at is null;
end;
$$;

REVOKE ALL ON FUNCTION public.request_rolls(p_profile_ids text[], p_label text, p_stat text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.request_rolls(p_profile_ids text[], p_label text, p_stat text) TO authenticated;

-- A side of a conversation is addressed by a key: 'anon', 'player:<profile id>', 'npc:<npc id>' (master only)
-- or 'contact:<phone_contacts.id>' (a player's own contact)
CREATE FUNCTION public.resolve_phone_party(p_key text, OUT profile_id text, OUT npc_id uuid) RETURNS record
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
declare
  v_kind text := split_part(p_key, ':', 1);
  v_id text := substr(p_key, length(split_part(p_key, ':', 1)) + 2);
begin
  if public.current_profile_id() is null then
    raise exception 'Not a participant' using errcode = '42501';
  end if;
  if p_key = 'anon' then return; end if;
  if v_kind = 'player' then
    select p.id into profile_id from public.profiles p where p.id = v_id and p.id <> 'master';
    if found then return; end if;
  elsif v_kind = 'npc' then
    if not public.is_master() then
      raise exception 'Only the master addresses NPCs by id' using errcode = '42501';
    end if;
    select n.id into npc_id from public.npcs n where n.id = v_id::uuid;
    if found then return; end if;
  elsif v_kind = 'contact' then
    select c.npc_id into npc_id from public.phone_contacts c
    where c.id = v_id::uuid and c.profile_id = public.current_profile_id();
    if found then return; end if;
  end if;
  -- 22023 answers with HTTP 400; P0002 would be a 500, which the client takes for a lost connection
  raise exception 'PHONE_PARTY_NOT_FOUND' using errcode = '22023';
end;
$$;

REVOKE ALL ON FUNCTION public.resolve_phone_party(p_key text, OUT profile_id text, OUT npc_id uuid) FROM PUBLIC;

-- The caller's own side. The master owns the anonym and the NPCs, and may look into a player's phone.
CREATE FUNCTION public.resolve_phone_self(p_self text, p_write boolean, OUT profile_id text, OUT npc_id uuid) RETURNS record
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
begin
  if public.is_master() then
    if p_write and p_self like 'player:%' then
      raise exception 'A player phone is read-only for the master' using errcode = '42501';
    end if;
  elsif p_self is distinct from 'player:' || public.current_profile_id() then
    raise exception 'Not your phone' using errcode = '42501';
  end if;
  select r.profile_id, r.npc_id into profile_id, npc_id from public.resolve_phone_party(p_self) r;
end;
$$;

REVOKE ALL ON FUNCTION public.resolve_phone_self(p_self text, p_write boolean, OUT profile_id text, OUT npc_id uuid) FROM PUBLIC;

-- p_icons are the keys of the icon set, which is kept in the code of the site. Returns the new icon if the old one
-- has been taken meanwhile, otherwise null.
CREATE FUNCTION public.restore_player(p_id text, p_icons text[]) RETURNS text
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
declare
  v_player public.profiles;
  v_icon text;
begin
  perform public.lock_player_list();
  select * into v_player from public.profiles where id = p_id and id <> 'master';
  if not found then raise exception 'PLAYER_NOT_FOUND'; end if;
  if v_player.archived_at is null then return null; end if;
  perform public.check_player_seat();
  if exists (select from public.profiles where archived_at is null and icon = v_player.icon) then
    select key into v_icon from unnest(p_icons) with ordinality as icons (key, place)
      where not exists (select from public.profiles where archived_at is null and icon = key)
      order by place limit 1;
    if v_icon is null then raise exception 'PLAYER_ICON_TAKEN'; end if;
  end if;
  update public.profiles set archived_at = null, icon = coalesce(v_icon, icon) where id = p_id;
  perform public.place_player(p_id, null);
  return v_icon;
end;
$$;

REVOKE ALL ON FUNCTION public.restore_player(p_id text, p_icons text[]) FROM PUBLIC;
GRANT ALL ON FUNCTION public.restore_player(p_id text, p_icons text[]) TO authenticated;

-- Not without the location. Skips NPCs and a map deleted since the scene was completed.
CREATE FUNCTION public.restore_scene(p_scene_id uuid) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
declare
  v_state public.table_state%rowtype;
  v_scene public.scenes%rowtype;
  v_snapshot jsonb;
  v_map_id uuid;
  v_scene_line_text text;
  v_photo jsonb;
  v_npc jsonb;
begin
  if not public.is_master() then
    raise exception 'Only the master can restore a scene' using errcode = '42501';
  end if;

  select * into v_state
  from public.table_state
  where id = 1
  for update;

  if exists (select 1 from public.scenes where status = 'active') then
    raise exception 'Another scene is already active' using errcode = '55000';
  end if;

  select * into v_scene
  from public.scenes
  where id = p_scene_id and status = 'completed'
  for update;

  if not found then
    raise exception 'Only a completed scene can be restored' using errcode = '55000';
  end if;

  if v_scene.location_id is null then
    raise exception 'The location of this scene is deleted' using errcode = '55000';
  end if;

  select snapshot into v_snapshot
  from public.scene_history_snapshots
  where scene_id = p_scene_id
  for update;

  if not found then
    raise exception 'Scene history snapshot is missing' using errcode = '55000';
  end if;

  -- Deleted since then: the centre of the table stays empty
  select id into v_map_id from public.location_maps
  where id = nullif(v_snapshot #>> '{selected_map,id}', '')::uuid and location_id = v_scene.location_id;
  v_scene_line_text := coalesce(v_snapshot ->> 'scene_line_text', '');

  delete from public.scene_photos where scene_id = p_scene_id;
  delete from public.scene_npcs where scene_id = p_scene_id;

  update public.scenes
  set status = 'active',
      completed_at = null,
      selected_map_id = v_map_id,
      scene_line_text = v_scene_line_text
  where id = p_scene_id;

  for v_photo in select value from jsonb_array_elements(v_snapshot -> 'photos')
  loop
    insert into public.scene_photos (
      id, scene_id, storage_path, caption, hidden, sort_order, created_at
    ) values (
      (v_photo ->> 'id')::uuid,
      p_scene_id,
      v_photo ->> 'storage_path',
      coalesce(v_photo ->> 'caption', ''),
      coalesce((v_photo ->> 'hidden')::boolean, false),
      coalesce((v_photo ->> 'sort_order')::integer, 0),
      coalesce((v_photo ->> 'created_at')::timestamptz, now())
    );
  end loop;

  for v_npc in select value from jsonb_array_elements(v_snapshot -> 'npcs')
  loop
    insert into public.scene_npcs (scene_id, npc_id)
    select p_scene_id, n.id from public.npcs n where n.id = (v_npc ->> 'npc_id')::uuid;
  end loop;

  insert into public.scene_master_notes (scene_id, content)
  values (p_scene_id, coalesce(v_snapshot ->> 'master_notes', ''))
  on conflict (scene_id) do update
  set content = excluded.content;

  update public.table_state
  set active_scene_id = p_scene_id,
      active_map_id = v_map_id,
      scene_line_text = v_scene_line_text
  where id = 1;

  return p_scene_id;
end;
$$;

REVOKE ALL ON FUNCTION public.restore_scene(p_scene_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.restore_scene(p_scene_id uuid) TO authenticated;

-- Moves a hidden roll to the shared log as the latest one. The id stays, so the master's own page knows it already.
CREATE FUNCTION public.reveal_hidden_roll(p_id uuid) RETURNS public.rolls
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
declare
  v_hidden public.hidden_rolls;
  v_roll public.rolls;
begin
  if not public.is_master() then
    raise exception 'Only the master can reveal a roll' using errcode = '42501';
  end if;
  delete from public.hidden_rolls where id = p_id returning * into v_hidden;
  if v_hidden.id is null then
    raise exception 'Hidden roll not found' using errcode = 'P0002';
  end if;
  insert into public.rolls (id, profile_id, value, label)
    values (v_hidden.id, 'master', v_hidden.value, v_hidden.label) returning * into v_roll;
  return v_roll;
end;
$$;

REVOKE ALL ON FUNCTION public.reveal_hidden_roll(p_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.reveal_hidden_roll(p_id uuid) TO authenticated;

-- Relations with removed players stay: the form does not know about them. The form does get removed readers
-- of a secret (read_character_secrets) and sends them back.
CREATE FUNCTION public.save_character_dossier(payload jsonb) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $_$
declare
  d public.character_dossiers;
  full_name text := regexp_replace(payload->>'name','^[[:space:]]+|[[:space:]]+$','','g');
  nickname text := regexp_replace(payload->>'alias','^[[:space:]]+|[[:space:]]+$','','g');
  photo text := payload->>'portrait_path';
  job text := payload->>'occupation';
  item jsonb;
  secret_id_new uuid;
  sequence_number integer := 0;
  old_secrets jsonb;

  linked uuid[];
begin
  if not public.is_master() then raise insufficient_privilege; end if;
  if coalesce(full_name,'')='' and coalesce(nickname,'')='' then
    raise exception 'Missing character name' using errcode = '23514';
  end if;
  full_name := coalesce(full_name,'');
  nickname := coalesce(nickname,'');
  if payload->>'id' is null then
    perform set_config('questroom.npc_with_alias', case when nickname <> '' then payload->>'npc_id' else '' end, true);
    insert into public.npcs(id,name,occupation,portrait_path)
      values((payload->>'npc_id')::uuid,full_name,job,photo);
    select * into strict d from public.character_dossiers where npc_id=(payload->>'npc_id')::uuid;
  else
    select * into strict d from public.character_dossiers where id=(payload->>'id')::uuid for update;
    perform set_config('questroom.npc_with_alias', case when nickname <> '' then d.npc_id::text else '' end, true);
    if d.npc_id is not null then
      update public.npcs set name=full_name,occupation=job,portrait_path=photo
        where id=d.npc_id and (name,occupation,portrait_path) is distinct from (full_name,job,photo);
    else
      update public.characters set name=full_name,occupation=job,portrait_path=photo
        where profile_id=d.profile_id and (name,occupation,portrait_path) is distinct from (full_name,job,photo);
    end if;
  end if;
  update public.character_dossiers set alias=nickname,role_description=payload->>'role_description',
    age=payload->>'age',status=payload->>'status',biography=payload->>'biography',updated_at=now()
    where id=d.id and (alias,role_description,age,status,biography) is distinct from
      (nickname,payload->>'role_description',payload->>'age',payload->>'status',payload->>'biography');
  if found then update public.character_refresh set revision = gen_random_uuid() where true; end if;
  if d.alias is distinct from nickname then
    -- The scene editor and the table listen to their own tables: touch the row so they reread the alias.
    update public.npcs set updated_at=now() where id=d.npc_id;
    update public.characters set updated_at=now() where profile_id=d.profile_id;
  end if;

  perform set_config('questroom.npc_with_alias', '', true);
  linked := array(
    select value::uuid from jsonb_array_elements_text(payload->'relations')
    union
    select o.id from public.character_relations r
      join public.character_dossiers o on o.id=case when r.first_id=d.id then r.second_id else r.first_id end
      where d.id in(r.first_id,r.second_id) and public.is_archived_profile(o.profile_id)
    order by 1);
  if linked <> array(select case when first_id=d.id then second_id else first_id end
    from public.character_relations where d.id in(first_id,second_id) order by 1) then
    delete from public.character_relations where d.id in(first_id,second_id);
    insert into public.character_relations select least(d.id,x),greatest(d.id,x) from unnest(linked) x;
    update public.character_refresh set revision = gen_random_uuid() where true;
  end if;

  old_secrets := public.read_character_secrets(d.id);
  if payload ? 'original_secrets' and old_secrets is distinct from payload->'original_secrets' then
    raise exception 'Secret access changed';
  end if;
  if old_secrets is distinct from payload->'secrets' then
    if jsonb_typeof(payload->'secrets') is distinct from 'array' then raise exception 'Missing secrets'; end if;

    delete from public.character_secrets where dossier_id=d.id;
    for item in select value from jsonb_array_elements(payload->'secrets') loop
      sequence_number := sequence_number+1;
      insert into public.character_secrets(dossier_id,body,visibility,position)
        values(d.id,item->>'body',item->>'visibility',sequence_number) returning id into secret_id_new;
      if item->>'visibility'='selected' then
        insert into public.character_secret_readers
          select distinct secret_id_new, c.profile_id
          from jsonb_array_elements_text(item->'readers') r join public.characters c on c.profile_id = r.value
          where c.profile_id <> 'master';
        if not found then raise exception 'Missing secret recipients'; end if;
        if exists (select from jsonb_array_elements_text(item->'readers') r
          where r.value = 'master' or not exists (select from public.characters c where c.profile_id = r.value)) then
          raise exception 'Unknown secret recipient';
        end if;
      end if;
    end loop;
    update public.character_refresh set revision=gen_random_uuid()
      where recipient='master' or
        array(select value->>'body' from jsonb_array_elements(old_secrets)
          where value->>'visibility'='all' or (value->'readers') ? recipient)
        is distinct from
        array(select value->>'body' from jsonb_array_elements(public.read_character_secrets(d.id))
          where value->>'visibility'='all' or (value->'readers') ? recipient);
  end if;
  return d.id;
end;
$_$;

REVOKE ALL ON FUNCTION public.save_character_dossier(payload jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.save_character_dossier(payload jsonb) TO authenticated;

-- Creates a location (p_id is null) or saves its text fields in one transaction
CREATE FUNCTION public.save_location(p_id uuid, p_title text, p_description text, p_notes text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
declare
  v_id uuid := p_id;
  v_title text := btrim(coalesce(p_title, ''), E' \t\r\n');
begin
  if not public.is_master() then
    raise exception 'Only the master edits locations' using errcode = '42501';
  end if;
  if v_title = '' then
    raise exception 'Missing location title' using errcode = '23514';
  end if;
  if v_id is null then
    insert into public.locations (title) values (v_title) returning id into v_id;
  else
    update public.locations set title = v_title where id = v_id;
    if not found then raise exception 'Location not found' using errcode = 'P0002'; end if;
  end if;
  update public.location_materials set description = coalesce(p_description, '') where location_id = v_id;
  insert into public.location_master_notes (location_id, content) values (v_id, coalesce(p_notes, ''))
  on conflict (location_id) do update set content = excluded.content, updated_at = now();
  return v_id;
end;
$$;

REVOKE ALL ON FUNCTION public.save_location(p_id uuid, p_title text, p_description text, p_notes text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.save_location(p_id uuid, p_title text, p_description text, p_notes text) TO authenticated;

-- A player names an unknown number in the own phone; an empty label takes it out of the contacts.
-- Only somebody the player can write to now: an old contact id must not bring back a closed conversation.
CREATE FUNCTION public.save_phone_contact(p_contact text, p_label text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
declare
  v_player text := public.current_profile_id();
  v_label text := btrim(regexp_replace(coalesce(p_label, ''), '[[:space:]]+', ' ', 'g'));
  v_contact public.phone_contacts;
begin
  if v_player is null or v_player = 'master' then
    raise exception 'Only a player saves contacts' using errcode = '42501';
  end if;
  if p_contact like 'contact:%' then
    select * into v_contact from public.phone_contacts c
    where c.id = substr(p_contact, 9)::uuid and c.profile_id = v_player for update;
  end if;
  if v_contact.id is null then raise exception 'PHONE_PARTY_NOT_FOUND' using errcode = '22023'; end if;
  if v_label <> '' and (v_contact.in_book or public.phone_lock_reason(v_player, null, v_contact.npc_id) is not null) then
    raise exception 'This number cannot be saved' using errcode = '42501';
  end if;
  update public.phone_contacts set label = v_label where id = v_contact.id and label <> v_label;
end;
$$;

REVOKE ALL ON FUNCTION public.save_phone_contact(p_contact text, p_label text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.save_phone_contact(p_contact text, p_label text) TO authenticated;

-- The scene editor saves the NPC and its dossier alias together, so "full name or alias" holds in one transaction
CREATE FUNCTION public.save_scene_editor_npc(p_id uuid, p_name text, p_alias text, p_occupation text, p_sleep smallint, p_hunger smallint, p_physical smallint, p_mental smallint) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
declare
  full_name text := btrim(coalesce(p_name, ''));
  nickname text := btrim(coalesce(p_alias, ''));
  npc_key uuid := coalesce(p_id, gen_random_uuid());
  saved public.npcs;
begin
  if not public.is_master() then raise insufficient_privilege; end if;
  if full_name = '' and nickname = '' then
    raise exception 'Missing character name' using errcode = '23514';
  end if;
  perform set_config('questroom.npc_with_alias', case when nickname <> '' then npc_key::text else '' end, true);
  if p_id is null then
    insert into public.npcs(id, name, occupation, sleep, hunger, physical, mental)
      values (npc_key, full_name, btrim(coalesce(p_occupation, '')), p_sleep, p_hunger, p_physical, p_mental)
      returning * into saved;
  else
    update public.npcs set name = full_name, occupation = btrim(coalesce(p_occupation, '')),
      sleep = p_sleep, hunger = p_hunger, physical = p_physical, mental = p_mental
      where id = p_id returning * into saved;
    if not found then raise exception 'NPC not found' using errcode = 'P0002'; end if;
  end if;
  perform set_config('questroom.npc_with_alias', '', true);
  update public.character_dossiers set alias = nickname, updated_at = now()
    where npc_id = saved.id and alias is distinct from nickname;
  if found then update public.character_refresh set revision = gen_random_uuid() where true; end if;
  return to_jsonb(saved) || jsonb_build_object('alias', nickname);
end;
$$;

REVOKE ALL ON FUNCTION public.save_scene_editor_npc(p_id uuid, p_name text, p_alias text, p_occupation text, p_sleep smallint, p_hunger smallint, p_physical smallint, p_mental smallint) FROM PUBLIC;
GRANT ALL ON FUNCTION public.save_scene_editor_npc(p_id uuid, p_name text, p_alias text, p_occupation text, p_sleep smallint, p_hunger smallint, p_physical smallint, p_mental smallint) TO authenticated;

-- p_recipients: [{"id": "<message id from the client>", "to": "<side key>"}]. All messages are saved or none.
-- A repeat with the same id returns the saved message, so «Повторить» never makes a second one.
CREATE FUNCTION public.send_phone_message(p_self text, p_recipients jsonb, p_body text) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $_$
declare
  v_self record;
  v_peer record;
  v_item jsonb;
  v_id uuid;
  v_saved public.phone_messages;
  v_body text := regexp_replace(coalesce(p_body, ''), '^[[:space:]]+|[[:space:]]+$', '', 'g');
  v_result jsonb := '[]'::jsonb;
begin
  select * into v_self from public.resolve_phone_self(p_self, true);
  if jsonb_typeof(p_recipients) is distinct from 'array' or jsonb_array_length(p_recipients) = 0 then
    raise exception 'No recipients' using errcode = '22023';
  end if;
  if v_self.profile_id is not null and jsonb_array_length(p_recipients) > 1 then
    raise exception 'Only the master writes to several players at once' using errcode = '42501';
  end if;

  for v_item in select value from jsonb_array_elements(p_recipients) loop
    v_id := (v_item ->> 'id')::uuid;
    if v_id is null then raise exception 'Missing message id' using errcode = '22023'; end if;
    select * into v_peer from public.resolve_phone_party(v_item ->> 'to');

    select * into v_saved from public.phone_messages where id = v_id;
    if not found then
      if v_self.profile_id is null then
        if v_peer.profile_id is null then
          raise exception 'The master writes to players only' using errcode = '42501';
        end if;
        if public.phone_lock_reason(null, v_peer.profile_id, null) is not null then
          raise exception 'PHONE_REPLY_CLOSED' using errcode = '42501';
        end if;
        if v_self.npc_id is not null then
          perform public.touch_phone_contact(v_peer.profile_id, v_self.npc_id, null, true);
        end if;
      else
        -- The master may take the NPC out of the book at this very moment
        perform 1 from public.phone_contacts c
        where c.profile_id = v_self.profile_id and c.npc_id = v_peer.npc_id for share;
        if public.phone_lock_reason(v_self.profile_id, v_peer.profile_id, v_peer.npc_id) is not null then
          raise exception 'PHONE_REPLY_CLOSED' using errcode = '42501';
        end if;
      end if;

      insert into public.phone_messages (
        id, sender_profile_id, sender_npc_id, recipient_profile_id, recipient_npc_id, body, created_at
      ) values (
        v_id, v_self.profile_id, v_self.npc_id, v_peer.profile_id, v_peer.npc_id, v_body, clock_timestamp()
      )
      on conflict (id) do nothing;
      select * into strict v_saved from public.phone_messages where id = v_id;
    end if;

    if (v_saved.sender_profile_id, v_saved.sender_npc_id, v_saved.recipient_profile_id, v_saved.recipient_npc_id, v_saved.body)
      is distinct from (v_self.profile_id, v_self.npc_id, v_peer.profile_id, v_peer.npc_id, v_body) then
      raise exception 'This message id is taken' using errcode = '23505';
    end if;
    v_result := v_result || jsonb_build_object('id', v_saved.id, 'created_at', v_saved.created_at);
  end loop;
  return v_result;
end;
$_$;

REVOKE ALL ON FUNCTION public.send_phone_message(p_self text, p_recipients jsonb, p_body text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.send_phone_message(p_self text, p_recipients jsonb, p_body text) TO authenticated;

-- The update policy of location_maps waits for the end of the active scene; access may change at any time
CREATE FUNCTION public.set_location_map_access(p_map_id uuid, p_is_open boolean) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
begin
  if not public.is_master() then
    raise exception 'Only the master opens maps' using errcode = '42501';
  end if;
  update public.location_maps set is_open_to_players = p_is_open where id = p_map_id;
  if not found then raise exception 'Map not found' using errcode = 'P0002'; end if;
end;
$$;

REVOKE ALL ON FUNCTION public.set_location_map_access(p_map_id uuid, p_is_open boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.set_location_map_access(p_map_id uuid, p_is_open boolean) TO authenticated;

-- Recently edited locations go first; opening and closing does not count as an edit
CREATE FUNCTION public.set_location_materials_updated_at() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog', 'public'
    AS $$
begin
  new.updated_at := now();
  return new;
end;
$$;

REVOKE ALL ON FUNCTION public.set_location_materials_updated_at() FROM PUBLIC;

-- Hiding also puts the NPC into the scene, in one transaction: players never see it in between
CREATE FUNCTION public.set_npc_ambush(p_scene_id uuid, p_npc_id uuid, p_ambush boolean) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
begin
  if not public.is_master() then
    raise exception 'Only the master sets an ambush' using errcode = '42501';
  end if;
  perform from public.scenes where id = p_scene_id and status in ('ready', 'active') for update;
  if not found then
    raise exception 'The scene is over or does not exist' using errcode = '55000';
  end if;
  if p_ambush then
    insert into public.scene_npc_ambush (scene_id, npc_id) values (p_scene_id, p_npc_id) on conflict do nothing;
    insert into public.scene_npcs (scene_id, npc_id) values (p_scene_id, p_npc_id) on conflict do nothing;
  else
    delete from public.scene_npc_ambush where scene_id = p_scene_id and npc_id = p_npc_id;
  end if;
  -- The only signal: the table of ambushes is not published
  update public.scenes set updated_at = now() where id = p_scene_id;
end;
$$;

REVOKE ALL ON FUNCTION public.set_npc_ambush(p_scene_id uuid, p_npc_id uuid, p_ambush boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.set_npc_ambush(p_scene_id uuid, p_npc_id uuid, p_ambush boolean) TO authenticated;

-- Security definer, so it checks the master itself
CREATE FUNCTION public.set_npc_stat(p_npc_id uuid, p_stat text, p_value integer) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
begin
  if not public.is_master() then
    raise exception 'Only the master can change NPC stats' using errcode = '42501';
  end if;

  if p_stat not in ('sleep', 'hunger', 'physical', 'mental') then
    raise exception 'Unknown stat %', p_stat using errcode = '22023';
  end if;

  if p_value not between 1 and 10 then
    raise exception 'Stat value must be between 1 and 10' using errcode = '22023';
  end if;

  update public.npcs
  set sleep = case when p_stat = 'sleep' then p_value else sleep end,
      hunger = case when p_stat = 'hunger' then p_value else hunger end,
      physical = case when p_stat = 'physical' then p_value else physical end,
      mental = case when p_stat = 'mental' then p_value else mental end
  where id = p_npc_id;

  if not found then
    raise exception 'NPC not found' using errcode = 'P0002';
  end if;
end;
$$;

REVOKE ALL ON FUNCTION public.set_npc_stat(p_npc_id uuid, p_stat text, p_value integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.set_npc_stat(p_npc_id uuid, p_stat text, p_value integer) TO authenticated;

CREATE FUNCTION public.set_phone_contact(p_profile_id text, p_npc_id uuid, p_in_book boolean) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
begin
  if not public.is_master() then
    raise exception 'Only the master edits phone books' using errcode = '42501';
  end if;
  if p_in_book is null then raise exception 'Missing in_book' using errcode = '22023'; end if;
  perform public.resolve_phone_party('player:' || p_profile_id);
  perform public.resolve_phone_party('npc:' || p_npc_id);
  if p_in_book or exists (
    select from public.phone_contacts c where c.profile_id = p_profile_id and c.npc_id = p_npc_id
  ) then
    perform public.touch_phone_contact(p_profile_id, p_npc_id, p_in_book, false);
  end if;
end;
$$;

REVOKE ALL ON FUNCTION public.set_phone_contact(p_profile_id text, p_npc_id uuid, p_in_book boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.set_phone_contact(p_profile_id text, p_npc_id uuid, p_in_book boolean) TO authenticated;

-- Runs with the caller's rights: RLS on characters lets only the master change a row. Not for a removed player:
-- the master may press at the very moment of the removal.
CREATE FUNCTION public.set_player_stat(p_profile_id text, p_stat text, p_value integer, p_reason text DEFAULT ''::text) RETURNS void
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog', 'public'
    AS $$
begin
  if p_stat is null or p_stat not in ('sleep', 'hunger', 'physical', 'mental') then
    raise exception 'Unknown stat %', p_stat using errcode = '22023';
  end if;
  if p_value is null or p_value not between 1 and 10 then
    raise exception 'Stat value must be between 1 and 10' using errcode = '22023';
  end if;
  perform public.use_stat_reason(p_reason);
  update public.characters
  set sleep = case when p_stat = 'sleep' then p_value else sleep end,
      hunger = case when p_stat = 'hunger' then p_value else hunger end,
      physical = case when p_stat = 'physical' then p_value else physical end,
      mental = case when p_stat = 'mental' then p_value else mental end
  where profile_id = (select id from public.profiles where id = p_profile_id and archived_at is null);
  if not found then
    raise exception 'The character is missing or not yours to change' using errcode = '42501';
  end if;
end;
$$;

REVOKE ALL ON FUNCTION public.set_player_stat(p_profile_id text, p_stat text, p_value integer, p_reason text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.set_player_stat(p_profile_id text, p_stat text, p_value integer, p_reason text) TO authenticated;

-- Recently edited articles go first; opening and closing does not count as an edit
CREATE FUNCTION public.set_text_updated_at() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog', 'public'
    AS $$
begin
  new.updated_at := now();
  return new;
end;
$$;

REVOKE ALL ON FUNCTION public.set_text_updated_at() FROM PUBLIC;

CREATE FUNCTION public.set_updated_at() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog'
    AS $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- «Показать всем». The photo must belong to the active scene and be visible, so the column is not granted to clients.
CREATE FUNCTION public.show_scene_photo(p_photo_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
declare
  v_scene_id uuid;
begin
  if not public.is_master() then
    raise exception 'Only the master shows photos to everyone' using errcode = '42501';
  end if;
  select id into v_scene_id from public.scenes where status = 'active' for update;
  if v_scene_id is null then
    raise exception 'There is no active scene on the table' using errcode = '55000';
  end if;
  if p_photo_id is not null then
    update public.scene_photos set hidden = false where id = p_photo_id and scene_id = v_scene_id;
    if not found then
      raise exception 'The photo is not in the active scene' using errcode = '22023';
    end if;
  end if;
  update public.scenes
  set shown_photo_id = p_photo_id, shown_photo_at = case when p_photo_id is not null then clock_timestamp() end
  where id = v_scene_id;
end;
$$;

REVOKE ALL ON FUNCTION public.show_scene_photo(p_photo_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.show_scene_photo(p_photo_id uuid) TO authenticated;

-- The master hears every change. The master's row is locked first, so concurrent writers queue instead of deadlocking.
CREATE FUNCTION public.signal_phone(p_profiles text[]) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
begin
  perform 1 from public.phone_refresh where recipient = 'master' for update;
  update public.phone_refresh set revision = gen_random_uuid()
  where recipient = 'master' or recipient = any (p_profiles);
end;
$$;

REVOKE ALL ON FUNCTION public.signal_phone(p_profiles text[]) FROM PUBLIC;

CREATE FUNCTION public.signal_phone_contacts() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
begin
  if exists (select from changed) then
    perform public.signal_phone(array(select profile_id from changed));
  end if;
  return null;
end;
$$;

REVOKE ALL ON FUNCTION public.signal_phone_contacts() FROM PUBLIC;

CREATE FUNCTION public.signal_phone_messages() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
begin
  if exists (select from changed) then
    perform public.signal_phone(array(
      select sender_profile_id from changed union select recipient_profile_id from changed
    ));
  end if;
  return null;
end;
$$;

REVOKE ALL ON FUNCTION public.signal_phone_messages() FROM PUBLIC;

-- A new name or portrait shows in old conversations too. Players hear only about NPCs from their book.
CREATE FUNCTION public.signal_phone_names() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
declare
  v_row jsonb := to_jsonb(new);
begin
  if v_row ->> 'profile_id' is not null then
    perform public.signal_phone(array(select recipient from public.phone_refresh));
  else
    perform public.signal_phone(array(
      select profile_id from public.phone_contacts
      where in_book and npc_id = coalesce(v_row ->> 'npc_id', v_row ->> 'id')::uuid
    ));
  end if;
  return null;
end;
$$;

REVOKE ALL ON FUNCTION public.signal_phone_names() FROM PUBLIC;

CREATE FUNCTION public.start_scene(p_scene_id uuid) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
declare
  v_scene public.scenes%rowtype;
begin
  if not public.is_master() then
    raise exception 'Only the master can start a scene' using errcode = '42501';
  end if;

  perform 1
  from public.table_state
  where id = 1
  for update;

  if exists (select 1 from public.scenes where status = 'active') then
    raise exception 'Another scene is already active' using errcode = '55000';
  end if;

  select * into v_scene
  from public.scenes
  where id = p_scene_id
  for update;

  if not found then
    raise exception 'Scene not found' using errcode = 'P0002';
  end if;

  if v_scene.status <> 'ready' then
    raise exception 'Only a ready scene can be started' using errcode = '55000';
  end if;

  update public.scenes
  set status = 'active', completed_at = null
  where id = p_scene_id;

  update public.table_state
  set active_scene_id = p_scene_id,
      active_map_id = v_scene.selected_map_id,
      scene_line_text = v_scene.scene_line_text
  where id = 1;

  return p_scene_id;
end;
$$;

REVOKE ALL ON FUNCTION public.start_scene(p_scene_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.start_scene(p_scene_id uuid) TO authenticated;

CREATE FUNCTION public.sync_active_scene_to_table_state() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
begin
  if new.status = 'active' then
    update public.table_state
    set active_map_id = new.selected_map_id,
        scene_line_text = new.scene_line_text
    where active_scene_id = new.id;
  end if;

  return new;
end;
$$;

REVOKE ALL ON FUNCTION public.sync_active_scene_to_table_state() FROM PUBLIC;

-- Signal updates of every row say "where true": Supabase's safeupdate rejects UPDATE without WHERE
CREATE FUNCTION public.sync_character_dossier() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
begin
  if tg_table_name='scene_npcs' then
    update public.character_refresh set revision=gen_random_uuid() where recipient='master';
    return null;
  end if;
  if tg_op = 'INSERT' then
    if tg_table_name = 'npcs' then
      insert into public.character_dossiers(npc_id) values(new.id);
    else
      insert into public.character_dossiers(profile_id) values(new.profile_id);
    end if;
  elsif tg_op = 'UPDATE' then
    if (to_jsonb(old) -> 'revealed') is not distinct from (to_jsonb(new) -> 'revealed')
      and (old.name, old.occupation, old.portrait_path) is not distinct from
        (new.name, new.occupation, new.portrait_path) then return null; end if;
  end if;
  update public.character_refresh set revision = gen_random_uuid() where true;
  return null;
end;
$$;

REVOKE ALL ON FUNCTION public.sync_character_dossier() FROM PUBLIC;

CREATE FUNCTION public.touch_location_materials() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
begin
  if tg_table_name = 'locations' then
    update public.location_materials set updated_at = now() where location_id = new.id;
  else
    update public.location_materials set updated_at = now()
    where location_id = case when tg_op = 'DELETE' then old.location_id else new.location_id end;
  end if;
  return null;
end;
$$;

REVOKE ALL ON FUNCTION public.touch_location_materials() FROM PUBLIC;

-- Creates the contact on first use; later calls only raise the flags they are asked for
CREATE FUNCTION public.touch_phone_contact(p_profile_id text, p_npc_id uuid, p_in_book boolean, p_has_written boolean) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
begin
  if not exists (select from public.phone_contacts c where c.profile_id = p_profile_id and c.npc_id = p_npc_id) then
    insert into public.phone_contacts (profile_id, npc_id, in_book, has_written, number)
    select p_profile_id, p_npc_id, false, false, candidate.number
    from (select lpad(n::text, 4, '0') as number from generate_series(0, 9999) n) candidate
    where not exists (
      select from public.phone_contacts c where c.profile_id = p_profile_id and c.number = candidate.number
    )
    order by random() limit 1
    on conflict (profile_id, npc_id) do nothing;
  end if;
  update public.phone_contacts c
  set in_book = coalesce(p_in_book, c.in_book), has_written = c.has_written or p_has_written
  where c.profile_id = p_profile_id and c.npc_id = p_npc_id
    and (c.in_book is distinct from coalesce(p_in_book, c.in_book) or (p_has_written and not c.has_written));
end;
$$;

REVOKE ALL ON FUNCTION public.touch_phone_contact(p_profile_id text, p_npc_id uuid, p_in_book boolean, p_has_written boolean) FROM PUBLIC;

-- Players get no events of npcs. Touching the active scene gives them one they can see, as for hidden photos.
CREATE FUNCTION public.touch_scene_on_npc_change() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_row jsonb := to_jsonb(new);
begin
  update public.scenes s set updated_at = now()
  where s.status = 'active' and exists (
    select from public.scene_npcs sn
    where sn.scene_id = s.id and sn.npc_id = coalesce(v_row ->> 'npc_id', v_row ->> 'id')::uuid
  );
  return null;
end;
$$;

REVOKE ALL ON FUNCTION public.touch_scene_on_npc_change() FROM PUBLIC;

-- A change of the NPCs of a scene reaches the table through scenes.updated_at, like photos and names do. A ready scene
-- too: the master sees the number of its NPCs while no scene is active.
CREATE FUNCTION public.touch_scene_on_npc_set() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
begin
  update public.scenes set updated_at = now()
  where id = coalesce(new.scene_id, old.scene_id) and status in ('ready', 'active');
  return null;
end;
$$;

REVOKE ALL ON FUNCTION public.touch_scene_on_npc_set() FROM PUBLIC;

-- Hiding a photo makes its row invisible to players, and Supabase Realtime sends no event for a row the
-- subscriber can no longer see. Touching the scene gives players an event they can see, and the table
-- re-reads the visible photos on it. A hidden photo also leaves the screens it was shown on.
CREATE FUNCTION public.touch_scene_on_photo_visibility() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  update public.scenes
  set updated_at = now(),
      shown_photo_id = case when new.hidden and shown_photo_id = new.id then null else shown_photo_id end
  where id = new.scene_id;
  return null;
end;
$$;

REVOKE ALL ON FUNCTION public.touch_scene_on_photo_visibility() FROM PUBLIC;

CREATE FUNCTION public.update_player(p_id text, p_name text, p_after text, p_icon text, p_icon_svg text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
declare
  v_old_name text;
begin
  perform public.lock_player_list();
  select name into v_old_name from public.profiles where id = p_id and id <> 'master' and archived_at is null;
  if not found then raise exception 'PLAYER_NOT_FOUND'; end if;
  perform public.check_player_form(p_id, p_name, p_icon, p_icon_svg);
  -- A character without a full name goes by the name of the player, unless the master has given an alias
  update public.character_dossiers set alias = p_name
    where profile_id = p_id and alias = v_old_name
      and exists (select from public.characters where profile_id = p_id and name = '');
  update public.profiles set name = p_name, icon = p_icon, icon_svg = p_icon_svg where id = p_id;
  perform public.place_player(p_id, p_after);
end;
$$;

REVOKE ALL ON FUNCTION public.update_player(p_id text, p_name text, p_after text, p_icon text, p_icon_svg text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.update_player(p_id text, p_name text, p_after text, p_icon text, p_icon_svg text) TO authenticated;

CREATE FUNCTION public.use_stat_reason(p_reason text) RETURNS void
    LANGUAGE sql
    SET search_path TO 'pg_catalog'
    AS $$
  select set_config('questroom.stat_reason',
    left(btrim(regexp_replace(coalesce(p_reason, ''), '[[:space:]]+', ' ', 'g')), 120), true);
$$;

REVOKE ALL ON FUNCTION public.use_stat_reason(p_reason text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.use_stat_reason(p_reason text) TO authenticated;

-- ---------- triggers ----------

CREATE TRIGGER character_dossiers_signal_phone AFTER UPDATE OF alias ON public.character_dossiers FOR EACH ROW WHEN ((old.alias IS DISTINCT FROM new.alias)) EXECUTE FUNCTION public.signal_phone_names();
CREATE TRIGGER character_dossiers_touch_active_scene AFTER UPDATE OF alias ON public.character_dossiers FOR EACH ROW WHEN (((new.npc_id IS NOT NULL) AND (old.alias IS DISTINCT FROM new.alias))) EXECUTE FUNCTION public.touch_scene_on_npc_change();
CREATE TRIGGER character_notes_set_updated_at BEFORE UPDATE ON public.character_notes FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER characters_log_stats AFTER UPDATE OF sleep, hunger, physical, mental ON public.characters FOR EACH ROW WHEN (((((old.sleep IS DISTINCT FROM new.sleep) OR (old.hunger IS DISTINCT FROM new.hunger)) OR (old.physical IS DISTINCT FROM new.physical)) OR (old.mental IS DISTINCT FROM new.mental))) EXECUTE FUNCTION public.log_stat_change();
CREATE TRIGGER characters_set_updated_at BEFORE UPDATE ON public.characters FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER characters_signal_phone AFTER UPDATE OF name, occupation, portrait_path ON public.characters FOR EACH ROW WHEN ((((old.name IS DISTINCT FROM new.name) OR (old.occupation IS DISTINCT FROM new.occupation)) OR (old.portrait_path IS DISTINCT FROM new.portrait_path))) EXECUTE FUNCTION public.signal_phone_names();
CREATE TRIGGER hidden_rolls_keep_latest AFTER INSERT ON public.hidden_rolls FOR EACH STATEMENT EXECUTE FUNCTION public.delete_old_hidden_rolls();
CREATE TRIGGER location_maps_added_or_removed AFTER INSERT OR DELETE ON public.location_maps FOR EACH ROW EXECUTE FUNCTION public.touch_location_materials();
CREATE TRIGGER location_maps_edited AFTER UPDATE ON public.location_maps FOR EACH ROW WHEN ((((old.label IS DISTINCT FROM new.label) OR (old.sort_order IS DISTINCT FROM new.sort_order)) OR (old.storage_path IS DISTINCT FROM new.storage_path))) EXECUTE FUNCTION public.touch_location_materials();
CREATE TRIGGER location_maps_prevent_active_delete BEFORE DELETE ON public.location_maps FOR EACH ROW EXECUTE FUNCTION public.prevent_delete_active_map();
CREATE TRIGGER location_maps_release_from_history BEFORE DELETE ON public.location_maps FOR EACH ROW EXECUTE FUNCTION public.release_map_from_history();
CREATE TRIGGER location_materials_edited BEFORE UPDATE ON public.location_materials FOR EACH ROW WHEN (((old.description IS DISTINCT FROM new.description) OR (old.background_path IS DISTINCT FROM new.background_path))) EXECUTE FUNCTION public.set_location_materials_updated_at();
CREATE TRIGGER locations_add_to_materials AFTER INSERT ON public.locations FOR EACH ROW EXECUTE FUNCTION public.add_location_to_materials();
CREATE TRIGGER locations_release_from_history BEFORE DELETE ON public.locations FOR EACH ROW EXECUTE FUNCTION public.release_location_from_history();
CREATE TRIGGER locations_renamed AFTER UPDATE ON public.locations FOR EACH ROW WHEN ((old.title IS DISTINCT FROM new.title)) EXECUTE FUNCTION public.touch_location_materials();
CREATE TRIGGER npc_notes_set_updated_at BEFORE UPDATE ON public.npc_notes FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER npcs_check_name BEFORE INSERT OR UPDATE OF name ON public.npcs FOR EACH ROW EXECUTE FUNCTION public.check_npc_name();
CREATE TRIGGER npcs_prevent_active_delete BEFORE DELETE ON public.npcs FOR EACH ROW EXECUTE FUNCTION public.prevent_delete_active_npc();
CREATE TRIGGER npcs_release_from_history BEFORE DELETE ON public.npcs FOR EACH ROW EXECUTE FUNCTION public.release_npc_from_history();
CREATE TRIGGER npcs_set_updated_at BEFORE UPDATE ON public.npcs FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER npcs_signal_phone AFTER UPDATE OF name, occupation, portrait_path ON public.npcs FOR EACH ROW WHEN ((((old.name IS DISTINCT FROM new.name) OR (old.occupation IS DISTINCT FROM new.occupation)) OR (old.portrait_path IS DISTINCT FROM new.portrait_path))) EXECUTE FUNCTION public.signal_phone_names();
CREATE TRIGGER npcs_touch_active_scene AFTER UPDATE OF name, portrait_path, revealed ON public.npcs FOR EACH ROW WHEN ((((old.name IS DISTINCT FROM new.name) OR (old.portrait_path IS DISTINCT FROM new.portrait_path)) OR (old.revealed IS DISTINCT FROM new.revealed))) EXECUTE FUNCTION public.touch_scene_on_npc_change();
CREATE TRIGGER phone_contacts_signal_delete AFTER DELETE ON public.phone_contacts REFERENCING OLD TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION public.signal_phone_contacts();
CREATE TRIGGER phone_contacts_signal_insert AFTER INSERT ON public.phone_contacts REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION public.signal_phone_contacts();
CREATE TRIGGER phone_contacts_signal_update AFTER UPDATE ON public.phone_contacts REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION public.signal_phone_contacts();
CREATE TRIGGER phone_messages_signal_delete AFTER DELETE ON public.phone_messages REFERENCING OLD TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION public.signal_phone_messages();
CREATE TRIGGER phone_messages_signal_insert AFTER INSERT ON public.phone_messages REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION public.signal_phone_messages();
CREATE TRIGGER phone_messages_signal_update AFTER UPDATE ON public.phone_messages REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION public.signal_phone_messages();
CREATE TRIGGER profiles_apply_archiving AFTER UPDATE OF archived_at ON public.profiles FOR EACH ROW WHEN (((old.archived_at IS NULL) <> (new.archived_at IS NULL))) EXECUTE FUNCTION public.apply_profile_archiving();
CREATE TRIGGER profiles_refresh_list AFTER INSERT OR DELETE OR UPDATE OF name, icon, icon_svg, "position", archived_at ON public.profiles FOR EACH STATEMENT EXECUTE FUNCTION public.refresh_profile_list();
CREATE TRIGGER refresh_materials_on_change AFTER INSERT OR DELETE ON public.location_materials FOR EACH ROW EXECUTE FUNCTION public.refresh_materials();
CREATE TRIGGER refresh_materials_on_change AFTER INSERT OR DELETE OR UPDATE ON public.rule_sections FOR EACH ROW EXECUTE FUNCTION public.refresh_materials();
CREATE TRIGGER refresh_materials_on_change AFTER INSERT OR DELETE OR UPDATE ON public.world_articles FOR EACH ROW EXECUTE FUNCTION public.refresh_materials();
CREATE TRIGGER refresh_materials_on_map_access AFTER UPDATE ON public.location_maps FOR EACH ROW WHEN ((old.is_open_to_players IS DISTINCT FROM new.is_open_to_players)) EXECUTE FUNCTION public.refresh_materials();
-- The map on the table decides which maps of an open location players see
CREATE TRIGGER refresh_materials_on_scene AFTER UPDATE ON public.scenes FOR EACH ROW WHEN ((((old.status = 'active'::text) OR (new.status = 'active'::text)) AND ((((old.status IS DISTINCT FROM new.status) OR (old.location_id IS DISTINCT FROM new.location_id)) OR (old.selected_map_id IS DISTINCT FROM new.selected_map_id)) OR (old.map_hidden IS DISTINCT FROM new.map_hidden)))) EXECUTE FUNCTION public.refresh_materials();
CREATE TRIGGER refresh_materials_on_update AFTER UPDATE ON public.location_materials FOR EACH ROW WHEN ((old.* IS DISTINCT FROM new.*)) EXECUTE FUNCTION public.refresh_materials();
CREATE TRIGGER refresh_scene_membership AFTER INSERT OR DELETE ON public.scene_npcs FOR EACH STATEMENT EXECUTE FUNCTION public.sync_character_dossier();
CREATE TRIGGER rolls_keep_latest AFTER INSERT ON public.rolls FOR EACH STATEMENT EXECUTE FUNCTION public.delete_old_rolls();
CREATE TRIGGER rule_sections_edited BEFORE UPDATE ON public.rule_sections FOR EACH ROW WHEN (((old.title IS DISTINCT FROM new.title) OR (old.body IS DISTINCT FROM new.body))) EXECUTE FUNCTION public.set_text_updated_at();
CREATE TRIGGER scene_master_notes_set_updated_at BEFORE UPDATE ON public.scene_master_notes FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER scene_npcs_forget AFTER DELETE ON public.scene_npcs FOR EACH ROW EXECUTE FUNCTION public.forget_scene_npc();
CREATE TRIGGER scene_npcs_touch_scene AFTER INSERT OR DELETE ON public.scene_npcs FOR EACH ROW EXECUTE FUNCTION public.touch_scene_on_npc_set();
CREATE TRIGGER scene_photos_prevent_active_delete BEFORE DELETE ON public.scene_photos FOR EACH ROW EXECUTE FUNCTION public.prevent_delete_active_photo();
CREATE TRIGGER scene_photos_touch_scene_on_hide AFTER UPDATE OF hidden ON public.scene_photos FOR EACH ROW WHEN ((old.hidden IS DISTINCT FROM new.hidden)) EXECUTE FUNCTION public.touch_scene_on_photo_visibility();
CREATE TRIGGER scenes_clear_shown_photo BEFORE UPDATE OF status ON public.scenes FOR EACH ROW WHEN ((old.status IS DISTINCT FROM new.status)) EXECUTE FUNCTION public.clear_shown_photo();
CREATE TRIGGER scenes_set_updated_at BEFORE UPDATE ON public.scenes FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER scenes_sync_active_table_state AFTER UPDATE OF selected_map_id, scene_line_text ON public.scenes FOR EACH ROW EXECUTE FUNCTION public.sync_active_scene_to_table_state();
CREATE TRIGGER sync_npc_dossier AFTER INSERT OR DELETE OR UPDATE ON public.npcs FOR EACH ROW EXECUTE FUNCTION public.sync_character_dossier();
CREATE TRIGGER sync_player_dossier AFTER INSERT OR DELETE OR UPDATE ON public.characters FOR EACH ROW EXECUTE FUNCTION public.sync_character_dossier();
CREATE TRIGGER table_state_set_updated_at BEFORE UPDATE ON public.table_state FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER world_articles_edited BEFORE UPDATE ON public.world_articles FOR EACH ROW WHEN ((((old.title IS DISTINCT FROM new.title) OR (old.body IS DISTINCT FROM new.body)) OR (old.image_path IS DISTINCT FROM new.image_path))) EXECUTE FUNCTION public.set_text_updated_at();

-- ---------- who sees and changes what ----------
-- RLS policies only filter rows; the role still needs the right to the table itself

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
GRANT SELECT(id) ON TABLE public.profiles TO anon;
GRANT SELECT(id) ON TABLE public.profiles TO authenticated;
GRANT SELECT(email) ON TABLE public.profiles TO anon;
GRANT SELECT(email) ON TABLE public.profiles TO authenticated;
GRANT SELECT(name) ON TABLE public.profiles TO anon;
GRANT SELECT(name) ON TABLE public.profiles TO authenticated;
GRANT SELECT(icon) ON TABLE public.profiles TO anon;
GRANT SELECT(icon) ON TABLE public.profiles TO authenticated;
GRANT SELECT("position") ON TABLE public.profiles TO anon;
GRANT SELECT("position") ON TABLE public.profiles TO authenticated;
GRANT SELECT(archived_at) ON TABLE public.profiles TO anon;
GRANT SELECT(archived_at) ON TABLE public.profiles TO authenticated;
GRANT SELECT(icon_svg) ON TABLE public.profiles TO anon;
GRANT SELECT(icon_svg) ON TABLE public.profiles TO authenticated;
CREATE POLICY profiles_read_active ON public.profiles FOR SELECT TO authenticated, anon USING ((archived_at IS NULL));
CREATE POLICY profiles_read_archived_participants ON public.profiles FOR SELECT TO authenticated USING ((( SELECT public.current_profile_id() AS current_profile_id) IS NOT NULL));

ALTER TABLE public.table_state ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON TABLE public.table_state TO authenticated;
CREATE POLICY table_state_read_authenticated ON public.table_state FOR SELECT TO authenticated USING ((( SELECT public.current_profile_id() AS current_profile_id) IS NOT NULL));

ALTER TABLE public.locations ENABLE ROW LEVEL SECURITY;
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.locations TO authenticated;
CREATE POLICY locations_delete_master ON public.locations FOR DELETE TO authenticated USING (( SELECT public.is_master() AS is_master));
CREATE POLICY locations_insert_master ON public.locations FOR INSERT TO authenticated WITH CHECK (( SELECT public.is_master() AS is_master));
CREATE POLICY locations_read_master_open_or_active ON public.locations FOR SELECT TO authenticated USING ((( SELECT public.is_master() AS is_master) OR public.is_location_open(id) OR (EXISTS ( SELECT
   FROM public.scenes s
  WHERE (s.location_id = locations.id)))));
CREATE POLICY locations_update_master ON public.locations FOR UPDATE TO authenticated USING (( SELECT public.is_master() AS is_master)) WITH CHECK (( SELECT public.is_master() AS is_master));

ALTER TABLE public.location_materials ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON TABLE public.location_materials TO authenticated;
GRANT UPDATE(background_path) ON TABLE public.location_materials TO authenticated;
GRANT UPDATE(is_in_materials) ON TABLE public.location_materials TO authenticated;
GRANT UPDATE(is_open_to_players) ON TABLE public.location_materials TO authenticated;
CREATE POLICY location_materials_read_master_or_open ON public.location_materials FOR SELECT TO authenticated USING ((( SELECT public.is_master() AS is_master) OR public.is_location_open(location_id)));
CREATE POLICY location_materials_update_master ON public.location_materials FOR UPDATE TO authenticated USING (( SELECT public.is_master() AS is_master)) WITH CHECK (( SELECT public.is_master() AS is_master));

ALTER TABLE public.location_master_notes ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON TABLE public.location_master_notes TO authenticated;
CREATE POLICY location_master_notes_read_master ON public.location_master_notes FOR SELECT TO authenticated USING (( SELECT public.is_master() AS is_master));

ALTER TABLE public.location_maps ENABLE ROW LEVEL SECURITY;
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.location_maps TO authenticated;
CREATE POLICY location_maps_delete_master ON public.location_maps FOR DELETE TO authenticated USING (( SELECT public.is_master() AS is_master));
CREATE POLICY location_maps_insert_master ON public.location_maps FOR INSERT TO authenticated WITH CHECK (( SELECT public.is_master() AS is_master));
CREATE POLICY location_maps_read_master_open_or_active ON public.location_maps FOR SELECT TO authenticated USING ((( SELECT public.is_master() AS is_master) OR public.can_see_location_map(id)));
CREATE POLICY location_maps_update_outside_active_scene ON public.location_maps FOR UPDATE TO authenticated USING ((( SELECT public.is_master() AS is_master) AND (NOT (EXISTS ( SELECT 1
   FROM public.scenes s
  WHERE ((s.location_id = location_maps.location_id) AND (s.status = 'active'::text))))))) WITH CHECK ((( SELECT public.is_master() AS is_master) AND (NOT (EXISTS ( SELECT 1
   FROM public.scenes s
  WHERE ((s.location_id = location_maps.location_id) AND (s.status = 'active'::text)))))));

ALTER TABLE public.scenes ENABLE ROW LEVEL SECURITY;
GRANT SELECT,DELETE ON TABLE public.scenes TO authenticated;
GRANT INSERT(location_id),UPDATE(location_id) ON TABLE public.scenes TO authenticated;
GRANT INSERT(selected_map_id),UPDATE(selected_map_id) ON TABLE public.scenes TO authenticated;
GRANT INSERT(title),UPDATE(title) ON TABLE public.scenes TO authenticated;
GRANT INSERT(scene_line_text),UPDATE(scene_line_text) ON TABLE public.scenes TO authenticated;
GRANT INSERT(map_hidden),UPDATE(map_hidden) ON TABLE public.scenes TO authenticated;
-- The master may delete any scene except the active one: deleting it would leave the table half-filled
CREATE POLICY scenes_delete_inactive ON public.scenes FOR DELETE TO authenticated USING ((( SELECT public.is_master() AS is_master) AND (status <> 'active'::text)));
CREATE POLICY scenes_insert_ready ON public.scenes FOR INSERT TO authenticated WITH CHECK ((( SELECT public.is_master() AS is_master) AND (status = 'ready'::text)));
CREATE POLICY scenes_read_master_or_active ON public.scenes FOR SELECT TO authenticated USING ((( SELECT public.is_master() AS is_master) OR ((status = 'active'::text) AND (( SELECT public.current_profile_id() AS current_profile_id) IS NOT NULL))));
CREATE POLICY scenes_update_editable ON public.scenes FOR UPDATE TO authenticated USING ((( SELECT public.is_master() AS is_master) AND (status = ANY (ARRAY['ready'::text, 'active'::text])))) WITH CHECK ((( SELECT public.is_master() AS is_master) AND (status = ANY (ARRAY['ready'::text, 'active'::text]))));

ALTER TABLE public.scene_master_notes ENABLE ROW LEVEL SECURITY;
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.scene_master_notes TO authenticated;
CREATE POLICY scene_master_notes_read_master ON public.scene_master_notes FOR SELECT TO authenticated USING (( SELECT public.is_master() AS is_master));
CREATE POLICY scene_master_notes_write_before_completion ON public.scene_master_notes TO authenticated USING ((( SELECT public.is_master() AS is_master) AND (EXISTS ( SELECT 1
   FROM public.scenes s
  WHERE ((s.id = scene_master_notes.scene_id) AND (s.status = ANY (ARRAY['ready'::text, 'active'::text]))))))) WITH CHECK ((( SELECT public.is_master() AS is_master) AND (EXISTS ( SELECT 1
   FROM public.scenes s
  WHERE ((s.id = scene_master_notes.scene_id) AND (s.status = ANY (ARRAY['ready'::text, 'active'::text])))))));

ALTER TABLE public.scene_photos ENABLE ROW LEVEL SECURITY;
GRANT SELECT,INSERT,DELETE ON TABLE public.scene_photos TO authenticated;
GRANT UPDATE(storage_path) ON TABLE public.scene_photos TO authenticated;
GRANT UPDATE(caption) ON TABLE public.scene_photos TO authenticated;
GRANT UPDATE(hidden) ON TABLE public.scene_photos TO authenticated;
GRANT UPDATE(sort_order) ON TABLE public.scene_photos TO authenticated;
CREATE POLICY scene_photos_delete_master ON public.scene_photos FOR DELETE TO authenticated USING ((( SELECT public.is_master() AS is_master) AND (EXISTS ( SELECT 1
   FROM public.scenes s
  WHERE ((s.id = scene_photos.scene_id) AND (s.status = 'ready'::text))))));
CREATE POLICY scene_photos_insert_master ON public.scene_photos FOR INSERT TO authenticated WITH CHECK ((( SELECT public.is_master() AS is_master) AND (EXISTS ( SELECT 1
   FROM public.scenes s
  WHERE ((s.id = scene_photos.scene_id) AND (s.status = ANY (ARRAY['ready'::text, 'active'::text])))))));
CREATE POLICY scene_photos_read_master_or_visible_active ON public.scene_photos FOR SELECT TO authenticated USING ((( SELECT public.is_master() AS is_master) OR ((NOT hidden) AND (EXISTS ( SELECT 1
   FROM public.scenes s
  WHERE ((s.id = scene_photos.scene_id) AND (s.status = 'active'::text)))))));
CREATE POLICY scene_photos_update_master ON public.scene_photos FOR UPDATE TO authenticated USING ((( SELECT public.is_master() AS is_master) AND (EXISTS ( SELECT 1
   FROM public.scenes s
  WHERE ((s.id = scene_photos.scene_id) AND (s.status = ANY (ARRAY['ready'::text, 'active'::text]))))))) WITH CHECK ((( SELECT public.is_master() AS is_master) AND (EXISTS ( SELECT 1
   FROM public.scenes s
  WHERE ((s.id = scene_photos.scene_id) AND (s.status = ANY (ARRAY['ready'::text, 'active'::text])))))));

ALTER TABLE public.scene_history_snapshots ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON TABLE public.scene_history_snapshots TO authenticated;
CREATE POLICY scene_history_snapshots_master_read ON public.scene_history_snapshots FOR SELECT TO authenticated USING (( SELECT public.is_master() AS is_master));

ALTER TABLE public.npcs ENABLE ROW LEVEL SECURITY;
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.npcs TO authenticated;
CREATE POLICY npcs_delete_master ON public.npcs FOR DELETE TO authenticated USING (( SELECT public.is_master() AS is_master));
CREATE POLICY npcs_insert_master ON public.npcs FOR INSERT TO authenticated WITH CHECK (( SELECT public.is_master() AS is_master));
CREATE POLICY npcs_read_master ON public.npcs FOR SELECT TO authenticated USING (( SELECT public.is_master() AS is_master));
CREATE POLICY npcs_update_master ON public.npcs FOR UPDATE TO authenticated USING (( SELECT public.is_master() AS is_master)) WITH CHECK (( SELECT public.is_master() AS is_master));

ALTER TABLE public.npc_notes ENABLE ROW LEVEL SECURITY;
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.npc_notes TO authenticated;
CREATE POLICY npc_notes_master_only ON public.npc_notes TO authenticated USING (( SELECT public.is_master() AS is_master)) WITH CHECK (( SELECT public.is_master() AS is_master));

ALTER TABLE public.scene_npcs ENABLE ROW LEVEL SECURITY;
GRANT SELECT,INSERT,DELETE ON TABLE public.scene_npcs TO authenticated;
CREATE POLICY scene_npcs_delete_master ON public.scene_npcs FOR DELETE TO authenticated USING ((( SELECT public.is_master() AS is_master) AND (EXISTS ( SELECT 1
   FROM public.scenes s
  WHERE ((s.id = scene_npcs.scene_id) AND (s.status = ANY (ARRAY['ready'::text, 'active'::text])))))));
CREATE POLICY scene_npcs_insert_master ON public.scene_npcs FOR INSERT TO authenticated WITH CHECK ((( SELECT public.is_master() AS is_master) AND (EXISTS ( SELECT 1
   FROM public.scenes s
  WHERE ((s.id = scene_npcs.scene_id) AND (s.status = ANY (ARRAY['ready'::text, 'active'::text])))))));
CREATE POLICY scene_npcs_read_master_or_active_scene ON public.scene_npcs FOR SELECT TO authenticated USING ((( SELECT public.is_master() AS is_master) OR public.can_see_scene_npc(scene_id, npc_id)));

ALTER TABLE public.scene_npc_ambush ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON TABLE public.scene_npc_ambush TO authenticated;
CREATE POLICY scene_npc_ambush_read_master ON public.scene_npc_ambush FOR SELECT TO authenticated USING (( SELECT public.is_master() AS is_master));

ALTER TABLE public.map_tokens ENABLE ROW LEVEL SECURITY;
GRANT SELECT,DELETE ON TABLE public.map_tokens TO authenticated;
CREATE POLICY map_tokens_delete_master ON public.map_tokens FOR DELETE TO authenticated USING (( SELECT public.is_master() AS is_master));
CREATE POLICY map_tokens_read_allowed ON public.map_tokens FOR SELECT TO authenticated USING ((( SELECT public.is_master() AS is_master) OR ((EXISTS ( SELECT
   FROM public.scenes s
  WHERE ((s.id = map_tokens.scene_id) AND (s.selected_map_id = map_tokens.map_id) AND (NOT s.map_hidden)))) AND ((npc_id IS NULL) OR public.can_see_scene_npc(scene_id, npc_id)))));

ALTER TABLE public.characters ENABLE ROW LEVEL SECURITY;
GRANT SELECT,INSERT,UPDATE ON TABLE public.characters TO authenticated;
CREATE POLICY characters_insert_master ON public.characters FOR INSERT TO authenticated WITH CHECK (( SELECT public.is_master() AS is_master));
CREATE POLICY characters_read_authenticated ON public.characters FOR SELECT TO authenticated USING ((( SELECT public.current_profile_id() AS current_profile_id) IS NOT NULL));
CREATE POLICY characters_update_master ON public.characters FOR UPDATE TO authenticated USING (( SELECT public.is_master() AS is_master)) WITH CHECK (( SELECT public.is_master() AS is_master));

ALTER TABLE public.character_notes ENABLE ROW LEVEL SECURITY;
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.character_notes TO authenticated;
CREATE POLICY character_notes_delete_owner ON public.character_notes FOR DELETE TO authenticated USING (((profile_id = ( SELECT public.current_profile_id() AS current_profile_id)) AND (profile_id <> 'master'::text)));
CREATE POLICY character_notes_insert_owner ON public.character_notes FOR INSERT TO authenticated WITH CHECK (((profile_id = ( SELECT public.current_profile_id() AS current_profile_id)) AND (profile_id <> 'master'::text)));
CREATE POLICY character_notes_read_owner_or_master ON public.character_notes FOR SELECT TO authenticated USING ((( SELECT public.is_master() AS is_master) OR (profile_id = ( SELECT public.current_profile_id() AS current_profile_id))));
CREATE POLICY character_notes_update_owner ON public.character_notes FOR UPDATE TO authenticated USING (((profile_id = ( SELECT public.current_profile_id() AS current_profile_id)) AND (profile_id <> 'master'::text))) WITH CHECK (((profile_id = ( SELECT public.current_profile_id() AS current_profile_id)) AND (profile_id <> 'master'::text)));

ALTER TABLE public.stat_changes ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON TABLE public.stat_changes TO authenticated;
-- The reason may be personal: other players do not see it
CREATE POLICY stat_changes_read_own_or_master ON public.stat_changes FOR SELECT TO authenticated USING ((( SELECT public.is_master() AS is_master) OR (profile_id = ( SELECT public.current_profile_id() AS current_profile_id))));

ALTER TABLE public.character_dossiers ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON TABLE public.character_dossiers TO authenticated;
CREATE POLICY character_dossiers_read_participants ON public.character_dossiers FOR SELECT TO authenticated USING (public.can_read_dossier(id));

ALTER TABLE public.character_relations ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.character_secrets ENABLE ROW LEVEL SECURITY;
GRANT SELECT(id) ON TABLE public.character_secrets TO authenticated;
GRANT SELECT(dossier_id) ON TABLE public.character_secrets TO authenticated;
GRANT SELECT(body) ON TABLE public.character_secrets TO authenticated;
GRANT SELECT(visibility) ON TABLE public.character_secrets TO authenticated;
CREATE POLICY character_secrets_read_allowed ON public.character_secrets FOR SELECT TO authenticated USING ((( SELECT public.is_master() AS is_master) OR (public.can_read_dossier(dossier_id) AND ((visibility = 'all'::text) OR ((visibility = 'selected'::text) AND public.is_character_secret_reader(id))))));

ALTER TABLE public.character_secret_readers ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON TABLE public.character_secret_readers TO authenticated;
CREATE POLICY character_secret_readers_read_master ON public.character_secret_readers FOR SELECT TO authenticated USING (( SELECT public.is_master() AS is_master));

ALTER TABLE public.rolls ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON TABLE public.rolls TO authenticated;
GRANT INSERT(profile_id) ON TABLE public.rolls TO authenticated;
GRANT INSERT(value) ON TABLE public.rolls TO authenticated;
CREATE POLICY rolls_insert_own ON public.rolls FOR INSERT TO authenticated WITH CHECK ((profile_id = ( SELECT public.current_profile_id() AS current_profile_id)));
CREATE POLICY rolls_read_authenticated ON public.rolls FOR SELECT TO authenticated USING ((( SELECT public.current_profile_id() AS current_profile_id) IS NOT NULL));

ALTER TABLE public.hidden_rolls ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON TABLE public.hidden_rolls TO authenticated;
GRANT INSERT(value) ON TABLE public.hidden_rolls TO authenticated;
GRANT INSERT(label) ON TABLE public.hidden_rolls TO authenticated;
CREATE POLICY hidden_rolls_insert_master ON public.hidden_rolls FOR INSERT TO authenticated WITH CHECK (( SELECT public.is_master() AS is_master));
CREATE POLICY hidden_rolls_read_master ON public.hidden_rolls FOR SELECT TO authenticated USING (( SELECT public.is_master() AS is_master));

ALTER TABLE public.roll_requests ENABLE ROW LEVEL SECURITY;
GRANT SELECT,DELETE ON TABLE public.roll_requests TO authenticated;
CREATE POLICY roll_requests_delete_master ON public.roll_requests FOR DELETE TO authenticated USING (( SELECT public.is_master() AS is_master));
CREATE POLICY roll_requests_read_master_or_own ON public.roll_requests FOR SELECT TO authenticated USING ((( SELECT public.is_master() AS is_master) OR (profile_id = ( SELECT public.current_profile_id() AS current_profile_id))));

ALTER TABLE public.phone_messages ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON TABLE public.phone_messages TO authenticated;
CREATE POLICY phone_messages_read_master ON public.phone_messages FOR SELECT TO authenticated USING (( SELECT public.is_master() AS is_master));

ALTER TABLE public.phone_contacts ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON TABLE public.phone_contacts TO authenticated;
CREATE POLICY phone_contacts_read_master ON public.phone_contacts FOR SELECT TO authenticated USING (( SELECT public.is_master() AS is_master));

ALTER TABLE public.world_articles ENABLE ROW LEVEL SECURITY;
GRANT SELECT,DELETE ON TABLE public.world_articles TO authenticated;
GRANT INSERT(title),UPDATE(title) ON TABLE public.world_articles TO authenticated;
GRANT INSERT(body),UPDATE(body) ON TABLE public.world_articles TO authenticated;
GRANT UPDATE(image_path) ON TABLE public.world_articles TO authenticated;
GRANT UPDATE(is_open_to_players) ON TABLE public.world_articles TO authenticated;
CREATE POLICY world_articles_delete_master ON public.world_articles FOR DELETE TO authenticated USING (( SELECT public.is_master() AS is_master));
CREATE POLICY world_articles_insert_master ON public.world_articles FOR INSERT TO authenticated WITH CHECK (( SELECT public.is_master() AS is_master));
CREATE POLICY world_articles_read_master_or_open ON public.world_articles FOR SELECT TO authenticated USING ((( SELECT public.is_master() AS is_master) OR (is_open_to_players AND (( SELECT public.current_profile_id() AS current_profile_id) IS NOT NULL))));
CREATE POLICY world_articles_update_master ON public.world_articles FOR UPDATE TO authenticated USING (( SELECT public.is_master() AS is_master)) WITH CHECK (( SELECT public.is_master() AS is_master));

ALTER TABLE public.rule_sections ENABLE ROW LEVEL SECURITY;
GRANT SELECT,DELETE ON TABLE public.rule_sections TO authenticated;
GRANT INSERT(title),UPDATE(title) ON TABLE public.rule_sections TO authenticated;
GRANT INSERT(body),UPDATE(body) ON TABLE public.rule_sections TO authenticated;
CREATE POLICY rule_sections_delete_master ON public.rule_sections FOR DELETE TO authenticated USING (( SELECT public.is_master() AS is_master));
CREATE POLICY rule_sections_insert_master ON public.rule_sections FOR INSERT TO authenticated WITH CHECK (( SELECT public.is_master() AS is_master));
CREATE POLICY rule_sections_read_participants ON public.rule_sections FOR SELECT TO authenticated USING ((( SELECT public.current_profile_id() AS current_profile_id) IS NOT NULL));
CREATE POLICY rule_sections_update_master ON public.rule_sections FOR UPDATE TO authenticated USING (( SELECT public.is_master() AS is_master)) WITH CHECK (( SELECT public.is_master() AS is_master));

ALTER TABLE public.profile_list_refresh ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON TABLE public.profile_list_refresh TO authenticated;
CREATE POLICY profile_list_refresh_read_any_account ON public.profile_list_refresh FOR SELECT TO authenticated USING (true);

ALTER TABLE public.character_refresh ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON TABLE public.character_refresh TO authenticated;
CREATE POLICY own_character_refresh ON public.character_refresh FOR SELECT TO authenticated USING ((recipient = ( SELECT public.current_profile_id() AS current_profile_id)));

ALTER TABLE public.phone_refresh ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON TABLE public.phone_refresh TO authenticated;
CREATE POLICY phone_refresh_read_own ON public.phone_refresh FOR SELECT TO authenticated USING ((recipient = ( SELECT public.current_profile_id() AS current_profile_id)));

ALTER TABLE public.materials_refresh ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON TABLE public.materials_refresh TO authenticated;
CREATE POLICY materials_refresh_read_participants ON public.materials_refresh FOR SELECT TO authenticated USING ((( SELECT public.current_profile_id() AS current_profile_id) IS NOT NULL));

-- ---------- files ----------
-- Private buckets: pictures are read with the session of the participant. Limits are in bytes.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('location-backgrounds', 'location-backgrounds', false, 71680, array['image/jpeg', 'image/png', 'image/webp']),
  ('location-maps', 'location-maps', false, 71680, array['image/jpeg', 'image/png', 'image/webp']),
  ('portraits', 'portraits', false, 51200, array['image/jpeg', 'image/png', 'image/webp']),
  ('scene-photos', 'scene-photos', false, 51200, array['image/jpeg', 'image/png', 'image/webp']),
  ('world-images', 'world-images', false, 71680, array['image/jpeg', 'image/png', 'image/webp']);

CREATE POLICY questroom_assets_delete ON storage.objects FOR DELETE TO authenticated USING (public.is_questroom_bucket(bucket_id));
CREATE POLICY questroom_assets_delete_guard ON storage.objects AS RESTRICTIVE FOR DELETE USING (((NOT public.is_questroom_bucket(bucket_id)) OR ((auth.role() = 'authenticated'::text) AND public.can_delete_questroom_asset(bucket_id, name))));
CREATE POLICY questroom_assets_insert ON storage.objects FOR INSERT TO authenticated WITH CHECK (public.is_questroom_bucket(bucket_id));
CREATE POLICY questroom_assets_insert_guard ON storage.objects AS RESTRICTIVE FOR INSERT WITH CHECK (((NOT public.is_questroom_bucket(bucket_id)) OR ((auth.role() = 'authenticated'::text) AND public.can_insert_questroom_asset(bucket_id, name))));
CREATE POLICY questroom_assets_select ON storage.objects FOR SELECT TO authenticated USING (public.is_questroom_bucket(bucket_id));
-- Restrictive policies keep any other broad policy of the project from opening these buckets
CREATE POLICY questroom_assets_select_guard ON storage.objects AS RESTRICTIVE FOR SELECT USING (((NOT public.is_questroom_bucket(bucket_id)) OR ((auth.role() = 'authenticated'::text) AND public.can_read_questroom_asset(bucket_id, name))));
-- can_read_questroom_asset reads the tables with its own rights, so the check of the caller stands here too
CREATE POLICY questroom_assets_select_participants ON storage.objects AS RESTRICTIVE FOR SELECT TO authenticated USING (((NOT public.is_questroom_bucket(bucket_id)) OR (( SELECT public.current_profile_id() AS current_profile_id) IS NOT NULL)));
CREATE POLICY questroom_assets_update_guard ON storage.objects AS RESTRICTIVE FOR UPDATE USING ((NOT public.is_questroom_bucket(bucket_id))) WITH CHECK ((NOT public.is_questroom_bucket(bucket_id)));

-- ---------- realtime ----------

-- «Look here» on the map: the messages come from point_at_map only, nobody may send them directly
CREATE POLICY table_map_read_participants ON realtime.messages FOR SELECT TO authenticated USING (((extension = 'broadcast'::text) AND (( SELECT realtime.topic() AS topic) = 'questroom-table-map'::text) AND (( SELECT public.current_profile_id() AS current_profile_id) IS NOT NULL)));
-- Who is online: a private channel, open to participants only
CREATE POLICY table_presence_read_participants ON realtime.messages FOR SELECT TO authenticated USING (((extension = 'presence'::text) AND (( SELECT realtime.topic() AS topic) = 'questroom-table-presence'::text) AND (( SELECT public.current_profile_id() AS current_profile_id) IS NOT NULL)));
CREATE POLICY table_presence_track_participants ON realtime.messages FOR INSERT TO authenticated WITH CHECK (((extension = 'presence'::text) AND (( SELECT realtime.topic() AS topic) = 'questroom-table-presence'::text) AND (( SELECT public.current_profile_id() AS current_profile_id) IS NOT NULL)));

-- A table outside this list must not be subscribed to: Realtime refuses the whole channel. Everything else reaches the
-- site through the *_refresh tables and scenes.updated_at.
alter publication supabase_realtime add table
  public.character_notes,
  public.character_refresh,
  public.characters,
  public.map_tokens,
  public.materials_refresh,
  public.npc_notes,
  public.npcs,
  public.phone_refresh,
  public.profile_list_refresh,
  public.roll_requests,
  public.rolls,
  public.scene_history_snapshots,
  public.scene_master_notes,
  public.scene_photos,
  public.scenes,
  public.stat_changes,
  public.table_state;

-- ---------- rows the site cannot live without ----------

insert into public.table_state (id) values (1);
insert into public.materials_refresh default values;
insert into public.profile_list_refresh default values;

reset check_function_bodies;
