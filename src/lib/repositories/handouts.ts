// «Находки»: what the master hands out to players (docs/finds.md)
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '../supabase/database.types.ts'
import { removeOldAsset, replaceAsset } from './locations.ts'
import type { ProfileId } from './profiles.ts'
import { run, unwrap } from './scene-editor.ts'

type Client = SupabaseClient<Database>

// Why a handout is new to a player: the master opened it to them or gave it to their character, or its owner shows it
export interface HandoutNews {
  kind: 'opened' | 'given' | 'shown'
  at: string
}

export interface Handout {
  id: string
  title: string
  // Exactly one of the two is filled
  body: string | null
  imagePath: string | null
  caption: string
  // Empty for a player
  notes: string
  // Whom the master opened it to. A player finds only themselves here.
  readers: ProfileId[]
  // Whose character has it. A player knows this of their own things and of those shown to them.
  owner: ProfileId | null
  // When the owner got it
  ownedAt: string | null
  // Whom the owner shows it to: complete for the master and the owner, others find only themselves
  viewers: ProfileId[]
  // When this player got it last, null for the master
  receivedAt: string | null
  // What this player has not looked at yet; null when there is nothing of the kind
  news: HandoutNews | null
  // The server still has something to mark as seen, even if it is no news
  isUnseen: boolean
  // Somebody among those who have it has opened it. A player knows only of themselves.
  isSeen: boolean
}

// The scene on the table and what the master shows there to everyone
export interface TableHandout {
  sceneId: string
  handoutId: string | null
}

export interface HandoutContent {
  title: string
  body: string | null
  caption: string
  notes: string
}

interface Grant {
  profile_id: string
  seen_at: string | null
}

interface HandoutRow {
  id: string
  title: string
  body: string | null
  image_path: string | null
  image_caption: string | null
  handout_access: (Grant & { granted_at: string })[]
  handout_owners: (Grant & { received_at: string }) | null
  handout_shows: (Grant & { shown_at: string })[]
  handout_master_notes: { content: string } | null
}

const COLUMNS = `id, title, body, image_path, image_caption,
  handout_access(profile_id, granted_at, seen_at),
  handout_owners(profile_id, received_at, seen_at),
  handout_shows(profile_id, shown_at, seen_at),
  handout_master_notes(content)`

// The master gets the recently saved first, a player the recently received
export async function listHandouts(client: Client, self: ProfileId): Promise<Handout[]> {
  const rows = await unwrap<HandoutRow[]>(
    client.from('handouts').select(COLUMNS).order('updated_at', { ascending: false }).order('id'),
  )
  const handouts = rows.map((row) => toHandout(row, self))
  // Both dates come from Postgres in one format, so they compare as texts
  return self === 'master'
    ? handouts
    : handouts.sort((a, b) => (b.receivedAt ?? '').localeCompare(a.receivedAt ?? '') || a.id.localeCompare(b.id))
}

function toHandout(row: HandoutRow, self: ProfileId): Handout {
  const { handout_access: access, handout_owners: owner, handout_shows: shows } = row
  const grants = [
    ...access.map((grant) => ({ ...grant, kind: 'opened' as const, at: grant.granted_at })),
    ...(owner ? [{ ...owner, kind: 'given' as const, at: owner.received_at }] : []),
    ...shows.map((grant) => ({ ...grant, kind: 'shown' as const, at: grant.shown_at })),
  ]
  const received = grants.filter((grant) => grant.profile_id === self).sort((a, b) => a.at.localeCompare(b.at))
  const unseen = received.filter((grant) => !grant.seen_at)
  // Opening a thing to the one who has it gives them nothing
  const news = unseen.filter(({ kind }) => kind !== 'opened' || owner?.profile_id !== self).at(-1)
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    imagePath: row.image_path,
    caption: row.image_caption ?? '',
    notes: row.handout_master_notes?.content ?? '',
    readers: access.map((grant) => grant.profile_id),
    owner: owner?.profile_id ?? null,
    ownedAt: owner?.received_at ?? null,
    viewers: shows.map((grant) => grant.profile_id),
    receivedAt: received.at(-1)?.at ?? null,
    news: news ? { kind: news.kind, at: news.at } : null,
    isUnseen: unseen.length > 0,
    isSeen: grants.some((grant) => grant.seen_at),
  }
}

// `picture` is a new file, or the path of the one that stays; null for a text. The caller makes the id of a new handout,
// so a repeated save does not create a second one; isNew is false for one that must still exist. isClean is false when only the cleanup of the old file failed.
export async function saveHandout(
  client: Client,
  id: string,
  isNew: boolean,
  content: HandoutContent,
  picture: File | string | null,
  previousPath: string | null,
): Promise<{ isClean: boolean; path: string | null }> {
  let savedPath: string | null = null
  const saveRecord = async (path: string | null) => {
    await run(
      client.rpc('save_handout', {
        p_id: id,
        p_title: content.title,
        p_body: content.body,
        p_image_path: path,
        p_image_caption: path ? content.caption : null,
        p_notes: content.notes,
        p_is_new: isNew,
      }),
    )
    savedPath = path
  }
  if (typeof picture === 'string') {
    await saveRecord(picture)
    return { isClean: true, path: savedPath }
  }
  const isClean = await replaceAsset(client, 'handout-images', `handouts/${id}`, previousPath, picture, saveRecord)
  return { isClean, path: savedPath }
}

export async function deleteHandout(client: Client, handout: Handout): Promise<boolean> {
  await run(client.rpc('delete_handout', { p_id: handout.id }))
  return removeOldAsset(client, 'handout-images', handout.imagePath)
}

export async function setHandoutReaders(client: Client, id: string, profileIds: ProfileId[]): Promise<void> {
  await run(client.rpc('set_handout_access', { p_handout_id: id, p_profile_ids: profileIds }))
}

// null takes it back from the player
export async function setHandoutOwner(client: Client, id: string, profileId: ProfileId | null): Promise<void> {
  await run(client.rpc('set_handout_owner', { p_handout_id: id, p_profile_id: profileId }))
}

// The owner gives it to another player
export async function transferHandout(client: Client, id: string, profileId: ProfileId): Promise<void> {
  await run(client.rpc('transfer_handout', { p_handout_id: id, p_to_profile_id: profileId }))
}

// The owner shows it to these players and to nobody else
export async function showOwnHandout(client: Client, id: string, profileIds: ProfileId[]): Promise<void> {
  await run(client.rpc('show_own_handout', { p_handout_id: id, p_profile_ids: profileIds }))
}

// The master ends the showing of the owner
export async function stopHandoutShow(client: Client, id: string): Promise<void> {
  await run(client.rpc('stop_handout_show', { p_handout_id: id }))
}

export async function markHandoutSeen(client: Client, id: string): Promise<void> {
  await run(client.rpc('mark_handout_seen', { p_handout_id: id }))
}

export async function getTableHandout(client: Client): Promise<TableHandout | null> {
  const rows = await unwrap<{ id: string; shown_handout_id: string | null }[]>(
    client.from('scenes').select('id, shown_handout_id').eq('status', 'active'),
  )
  return rows[0] ? { sceneId: rows[0].id, handoutId: rows[0].shown_handout_id } : null
}

// Large on the table for everyone, and open to every player from now on. null takes it away.
export async function showHandoutOnTable(client: Client, id: string | null): Promise<void> {
  await run(client.rpc('show_handout_on_table', { p_handout_id: id }))
}
