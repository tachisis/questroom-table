import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '../supabase/database.types.ts'
import { toAppError } from '../supabase/errors.ts'
import { deleteSceneEditorNpc, removeSceneEditorAsset, uploadSceneEditorAsset } from './scene-editor.ts'
type Client = SupabaseClient<Database>
export type CharacterSecret = { body: string; visibility: 'master' | 'all' | 'selected'; readers: string[] }
export type Dossier = {
  id: string
  // Derived from the dossier link: npc_id for an NPC, profile_id for a player card
  kind: 'npc' | 'player'
  npc_id: string | null
  profile_id: string | null
  name: string
  alias: string
  role_description: string
  age: string
  occupation: string
  portrait_path: string | null
  status: 'alive' | 'dead' | 'unknown'
  biography: string
  relations: string[]
  // false: players do not see this NPC. Always true for a player card
  revealed: boolean
  in_scene: boolean
}
export async function listCharacters(client: Client) {
  const { data, error } = await client.rpc('list_character_dossiers')
  if (error) throw toAppError(error)
  return (data as Omit<Dossier, 'kind'>[])
    .map((row): Dossier => ({ ...row, kind: row.npc_id ? 'npc' : 'player' }))
    .sort(
      (a, b) =>
        Number(a.kind === 'npc') - Number(b.kind === 'npc') ||
        (a.name || a.alias).localeCompare(b.name || b.alias, 'ru', { sensitivity: 'base' }) ||
        a.id.localeCompare(b.id),
    )
}
export async function readCharacterSecrets(client: Client, id: string) {
  const { data, error } = await client.rpc('read_character_secrets', { target: id })
  if (error) throw toAppError(error)
  return (data as CharacterSecret[]).map((s) => ({ ...s, readers: s.readers ?? [], visibility: s.visibility ?? 'all' }))
}
// A section opened again must not depend on how fast the library forgets the closed channel of the same name
let channelCount = 0
export function watchCharacters(client: Client, profile: string, refresh: () => void) {
  let stopped = false
  const channel = client
    .channel(`character-catalog-${profile}-${++channelCount}`)
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'character_refresh', filter: 'recipient=eq.' + profile },
      refresh,
    )
    // The server starts to listen to the table later than SUBSCRIBED: a change in between gives no signal,
    // so read once more when it does. Comes again after every reconnect
    .on('system', {}, (payload: { extension?: string; status?: string }) => {
      if (payload.extension === 'postgres_changes' && payload.status === 'ok') refresh()
    })
  const subscribe = () => {
    if (!stopped) channel.subscribe()
  }
  // A section opened by its address mounts before the socket has the session token, and the server refuses
  // a filtered subscription to a guest for good. setAuth waits for the session.
  client.realtime.setAuth().then(subscribe, subscribe)
  return () => {
    stopped = true
    void client.removeChannel(channel)
  }
}
async function removePortrait(client: Client, path: string | null) {
  if (!path) return true
  try {
    await removeSceneEditorAsset(client, 'portraits', path)
    return true
  } catch {
    return false
  }
}
export async function saveCharacter(
  client: Client,
  draft: Omit<Dossier, 'id' | 'kind' | 'profile_id' | 'revealed' | 'in_scene'> & { id: string | null },
  secrets: CharacterSecret[],
  originalSecrets: CharacterSecret[],
  file: File | null,
  previous: string | null,
) {
  let path = draft.portrait_path
  if (file) {
    path =
      'npcs/' + (draft.npc_id ?? draft.id) + '-' + crypto.randomUUID() + (file.type === 'image/webp' ? '.webp' : '.jpg')
    await uploadSceneEditorAsset(client, 'portraits', path, file)
  }
  const { data, error } = await client.rpc('save_character_dossier', {
    payload: { ...draft, portrait_path: path, original_secrets: originalSecrets, secrets },
  })
  if (error) {
    if (file && error.code) await removePortrait(client, path)
    throw toAppError(error)
  }
  return { id: data, path, cleaned: path === previous || (await removePortrait(client, previous)) }
}
export async function deleteCharacter(client: Client, character: Dossier) {
  if (!character.npc_id || character.in_scene) return false
  await deleteSceneEditorNpc(client, character.npc_id)
  return removePortrait(client, character.portrait_path)
}
