-- Character phone: conversations between players, NPCs and the master's «Аноним» (docs/phone.md).
-- Clients go through the functions below; only the master may read the tables directly.
-- The direct insert used by the deployed master form stays until 20261222000200_phone_close_direct_insert.sql.

-- ---------- tables ----------

-- Both sender columns empty: the anonym. Both recipient columns empty: a reply to the anonym.
-- Messages sent before this migration become anonymous without a data move.
alter table public.phone_messages
  alter column recipient_profile_id drop not null,
  add column sender_profile_id text references public.profiles(id) on delete cascade
    check (sender_profile_id <> 'master'),
  add column sender_npc_id uuid references public.npcs(id) on delete cascade,
  add column recipient_npc_id uuid references public.npcs(id) on delete cascade,
  add column read_at timestamptz,
  add constraint phone_messages_one_sender check (num_nonnulls(sender_profile_id, sender_npc_id) <= 1),
  add constraint phone_messages_one_recipient check (num_nonnulls(recipient_profile_id, recipient_npc_id) <= 1),
  add constraint phone_messages_has_player check (num_nonnulls(sender_profile_id, recipient_profile_id) >= 1),
  add constraint phone_messages_not_to_self check (sender_profile_id is distinct from recipient_profile_id);

-- Nobody could open the phone before: old messages must not arrive as new ones
update public.phone_messages set read_at = now() where true;

drop index public.phone_messages_recipient_created_idx;
create index phone_messages_recipient_profile_idx
  on public.phone_messages (recipient_profile_id, created_at desc, id desc);
create index phone_messages_recipient_npc_idx
  on public.phone_messages (recipient_npc_id, created_at desc, id desc);
create index phone_messages_sender_profile_idx
  on public.phone_messages (sender_profile_id, created_at desc, id desc);
create index phone_messages_sender_npc_idx
  on public.phone_messages (sender_npc_id, created_at desc, id desc);

-- A player's link to an NPC: a contact of the phone book or an unknown sender. A player sees the NPC
-- under this id, never under npc_id: the catalog would give the name away.
create table public.phone_contacts (
  id uuid primary key default gen_random_uuid(),
  profile_id text not null references public.profiles(id) on delete cascade check (profile_id <> 'master'),
  npc_id uuid not null references public.npcs(id) on delete cascade,
  in_book boolean not null,
  -- The NPC has written at least once, even if the master deleted the message: tells the player why there is no input
  has_written boolean not null default false,
  number text not null check (number ~ '^[0-9]{4}$'),
  unique (profile_id, npc_id),
  unique (profile_id, number)
);
create index phone_contacts_npc_idx on public.phone_contacts (npc_id);

-- «Read again» signal, one row per profile, as character_refresh. No text and no ids of messages.
create table public.phone_refresh (
  recipient text primary key references public.profiles(id) on delete cascade,
  revision uuid not null default gen_random_uuid()
);
insert into public.phone_refresh (recipient) select id from public.profiles;

alter table public.phone_contacts enable row level security;
alter table public.phone_refresh enable row level security;
revoke all on public.phone_contacts, public.phone_refresh from public, anon, authenticated;
grant select on public.phone_contacts, public.phone_refresh to authenticated;

drop policy phone_messages_read_master_or_recipient on public.phone_messages;
create policy phone_messages_read_master on public.phone_messages for select to authenticated
using ((select public.is_master()));
create policy phone_contacts_read_master on public.phone_contacts for select to authenticated
using ((select public.is_master()));
create policy phone_refresh_read_own on public.phone_refresh for select to authenticated
using (recipient = (select public.current_profile_id()));

-- DELETE events reach every subscriber without RLS, so the messages themselves are not published
alter publication supabase_realtime drop table public.phone_messages;
alter publication supabase_realtime add table public.phone_refresh;

-- ---------- signals ----------

-- The master hears every change. The master's row is locked first, so concurrent writers queue instead of deadlocking.
create function public.signal_phone(p_profiles text[]) returns void language plpgsql security definer
set search_path = pg_catalog, public as $$
begin
  perform 1 from public.phone_refresh where recipient = 'master' for update;
  update public.phone_refresh set revision = gen_random_uuid()
  where recipient = 'master' or recipient = any (p_profiles);
end;
$$;

create function public.signal_phone_messages() returns trigger language plpgsql security definer
set search_path = pg_catalog, public as $$
begin
  if exists (select from changed) then
    perform public.signal_phone(array(
      select sender_profile_id from changed union select recipient_profile_id from changed
    ));
  end if;
  return null;
end;
$$;
create trigger phone_messages_signal_insert after insert on public.phone_messages
referencing new table as changed for each statement execute function public.signal_phone_messages();
create trigger phone_messages_signal_update after update on public.phone_messages
referencing new table as changed for each statement execute function public.signal_phone_messages();
create trigger phone_messages_signal_delete after delete on public.phone_messages
referencing old table as changed for each statement execute function public.signal_phone_messages();

create function public.signal_phone_contacts() returns trigger language plpgsql security definer
set search_path = pg_catalog, public as $$
begin
  if exists (select from changed) then
    perform public.signal_phone(array(select profile_id from changed));
  end if;
  return null;
end;
$$;
create trigger phone_contacts_signal_insert after insert on public.phone_contacts
referencing new table as changed for each statement execute function public.signal_phone_contacts();
create trigger phone_contacts_signal_update after update on public.phone_contacts
referencing new table as changed for each statement execute function public.signal_phone_contacts();
create trigger phone_contacts_signal_delete after delete on public.phone_contacts
referencing old table as changed for each statement execute function public.signal_phone_contacts();

-- A new name or portrait shows in old conversations too. Players hear only about NPCs from their book.
create function public.signal_phone_names() returns trigger language plpgsql security definer
set search_path = pg_catalog, public as $$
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
create trigger npcs_signal_phone after update of name, occupation, portrait_path on public.npcs
for each row when ((old.name, old.occupation, old.portrait_path) is distinct from (new.name, new.occupation, new.portrait_path))
execute function public.signal_phone_names();
create trigger characters_signal_phone after update of name, occupation, portrait_path on public.characters
for each row when ((old.name, old.occupation, old.portrait_path) is distinct from (new.name, new.occupation, new.portrait_path))
execute function public.signal_phone_names();
create trigger character_dossiers_signal_phone after update of alias on public.character_dossiers
for each row when (old.alias is distinct from new.alias)
execute function public.signal_phone_names();

-- ---------- participants ----------

-- A side of a conversation is addressed by a key: 'anon', 'player:den', 'npc:<npc id>' (master only)
-- or 'contact:<phone_contacts.id>' (a player's own contact).
create function public.resolve_phone_party(p_key text, out profile_id text, out npc_id uuid)
language plpgsql stable security definer
set search_path = pg_catalog, public as $$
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

-- The caller's own side. The master owns the anonym and the NPCs, and may look into a player's phone.
create function public.resolve_phone_self(p_self text, p_write boolean, out profile_id text, out npc_id uuid)
language plpgsql stable security definer
set search_path = pg_catalog, public as $$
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

-- What the caller may know about a side of the conversation. p_book: whose phone book decides about an NPC.
create function public.describe_phone_party(p_profile_id text, p_npc_id uuid, p_book text) returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, public as $$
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
      'name', '', 'occupation', '', 'portrait_path', null, 'number', v_contact.number);
  end if;
  select jsonb_build_object(
    'key', case when v_master then 'npc:' || n.id else 'contact:' || v_contact.id end, 'kind', 'npc',
    'name', coalesce(nullif(btrim(n.name), ''), nullif(btrim(d.alias), ''), ''),
    'occupation', n.occupation, 'portrait_path', n.portrait_path,
    'in_book', case when p_book is not null then coalesce(v_contact.in_book, false) end)
  into v_result
  from public.npcs n left join public.character_dossiers d on d.npc_id = n.id
  where n.id = p_npc_id;
  return v_result;
end;
$$;

-- Every message between two sides; one of them is always a player
create function public.phone_conversation(p_self_profile text, p_self_npc uuid, p_peer_profile text, p_peer_npc uuid)
returns setof public.phone_messages language sql stable security definer
set search_path = pg_catalog, public as $$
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

-- Why a player cannot write to this side: null when they can. The one place with the «who may write to whom» table.
create function public.phone_lock_reason(p_player text, p_peer_profile text, p_peer_npc uuid) returns text
language plpgsql stable security definer
set search_path = pg_catalog, public as $$
declare
  v_contact public.phone_contacts;
begin
  if p_peer_profile is not null then
    return case when p_peer_profile = p_player then 'self' end;
  end if;
  if exists (
    select from public.phone_messages m
    where m.recipient_profile_id = p_player and m.sender_profile_id is null
      and m.sender_npc_id is not distinct from p_peer_npc
  ) then
    return null;
  end if;
  if p_peer_npc is null then return 'no-messages'; end if;
  select * into v_contact from public.phone_contacts c where c.profile_id = p_player and c.npc_id = p_peer_npc;
  if v_contact.in_book then return null; end if;
  return case when v_contact.has_written then 'no-messages' else 'not-in-book' end;
end;
$$;

-- Creates the contact on first use; later calls only raise the flags they are asked for
create function public.touch_phone_contact(p_profile_id text, p_npc_id uuid, p_in_book boolean, p_has_written boolean)
returns void language plpgsql security definer
set search_path = pg_catalog, public as $$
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

-- ---------- client functions ----------

-- p_recipients: [{"id": "<message id from the client>", "to": "<side key>"}]. All messages are saved or none.
-- A repeat with the same id returns the saved message, so «Повторить» never makes a second one.
create function public.send_phone_message(p_self text, p_recipients jsonb, p_body text) returns jsonb
language plpgsql security definer
set search_path = pg_catalog, public as $$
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
$$;

-- The phone book of a player, or the four players for the anonym and the NPCs
create function public.list_phone_contacts(p_self text) returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, public as $$
declare
  v_self record;
begin
  select * into v_self from public.resolve_phone_self(p_self, false);
  return (
    select coalesce(jsonb_agg(party), '[]'::jsonb) from (
      select public.describe_phone_party(p.id, null, null) as party
      from public.profiles p where p.id <> 'master' and p.id is distinct from v_self.profile_id
      union all
      select public.describe_phone_party(null, c.npc_id, c.profile_id)
      from public.phone_contacts c where c.profile_id = v_self.profile_id and c.in_book
    ) parties
  );
end;
$$;

create function public.set_phone_contact(p_profile_id text, p_npc_id uuid, p_in_book boolean) returns void
language plpgsql security definer
set search_path = pg_catalog, public as $$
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

-- p_owner: 'player:den', 'npc:<id>' or 'master' (the anonym and all NPCs together).
-- unread is counted only in one's own phone: the master sees a player's phone without counters.
create function public.list_phone_threads(p_owner text) returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, public as $$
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

-- The newest p_limit messages, oldest first. locked: why the caller cannot write here (null: can).
create function public.list_phone_messages(p_self text, p_peer text, p_limit integer default 50) returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, public as $$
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
        when v_self.profile_id is null then null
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

-- For the counters and the notification. The master hears the anonym and the NPCs, not the players' own chats.
create function public.list_unread_phone_messages() returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, public as $$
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

-- Incoming messages up to the last one shown, inclusive: a newer one may already be on its way
create function public.mark_phone_thread_read(p_self text, p_peer text, p_last_at timestamptz, p_last_id uuid)
returns void language plpgsql security definer
set search_path = pg_catalog, public as $$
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

create function public.delete_phone_message(p_id uuid) returns void language plpgsql security definer
set search_path = pg_catalog, public as $$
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

revoke all on function
  public.signal_phone(text[]), public.signal_phone_messages(), public.signal_phone_contacts(), public.signal_phone_names(),
  public.resolve_phone_party(text), public.resolve_phone_self(text, boolean),
  public.describe_phone_party(text, uuid, text), public.phone_conversation(text, uuid, text, uuid),
  public.phone_lock_reason(text, text, uuid), public.touch_phone_contact(text, uuid, boolean, boolean),
  public.send_phone_message(text, jsonb, text), public.list_phone_contacts(text),
  public.set_phone_contact(text, uuid, boolean), public.list_phone_threads(text),
  public.list_phone_messages(text, text, integer), public.list_unread_phone_messages(),
  public.mark_phone_thread_read(text, text, timestamptz, uuid), public.delete_phone_message(uuid)
from public, anon, authenticated;
grant execute on function
  public.send_phone_message(text, jsonb, text), public.list_phone_contacts(text),
  public.set_phone_contact(text, uuid, boolean), public.list_phone_threads(text),
  public.list_phone_messages(text, text, integer), public.list_unread_phone_messages(),
  public.mark_phone_thread_read(text, text, timestamptz, uuid), public.delete_phone_message(uuid)
to authenticated;
