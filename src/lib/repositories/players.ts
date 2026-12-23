// The section «Игроки» of the master (docs/players.md). The list and the names change through functions of the database;
// users and passwords of Auth through the Edge Function manage-players.
import {
  FunctionsFetchError,
  FunctionsHttpError,
  FunctionsRelayError,
  type SupabaseClient,
} from '@supabase/supabase-js'
import type { Database } from '../supabase/database.types.ts'
import { AppError, toAppError } from '../supabase/errors.ts'
import type { ProfileId } from './profiles.ts'

type Client = SupabaseClient<Database>

export interface Player {
  id: ProfileId
  name: string
  icon: string | null
  iconSvg: string | null
  // When the player was removed from the game
  archivedAt: string | null
  // Full name of the character, empty until the master fills in the card
  characterName: string
  portraitPath: string | null
}

export interface PlayerForm {
  name: string
  // One of the two is null: a key of PLAYER_ICONS or the text of an SVG
  icon: string | null
  iconSvg: string | null
  // The player before this one in the lists; '' is the beginning
  after: ProfileId
}

// Everyone but the master, in the order of the lists, removed players too
export async function listPlayers(client: Client): Promise<Player[]> {
  const [profiles, characters] = await Promise.all([
    client.from('profiles').select('id, name, icon, icon_svg, archived_at').neq('id', 'master').order('position'),
    client.from('characters').select('profile_id, name, portrait_path'),
  ])
  if (profiles.error) throw toAppError(profiles.error, profiles.status)
  if (characters.error) throw toAppError(characters.error, characters.status)
  return profiles.data.map((profile) => {
    const character = characters.data.find((row) => row.profile_id === profile.id)
    return {
      id: profile.id,
      name: profile.name,
      icon: profile.icon,
      iconSvg: profile.icon_svg,
      archivedAt: profile.archived_at,
      characterName: character?.name.trim() ?? '',
      portraitPath: character?.portrait_path ?? null,
    }
  })
}

export async function updatePlayer(client: Client, id: ProfileId, form: PlayerForm): Promise<void> {
  const { error, status } = await client.rpc('update_player', {
    p_id: id,
    p_name: form.name,
    p_after: form.after,
    p_icon: form.icon,
    p_icon_svg: form.iconSvg,
  })
  if (error) throw toAppError(error, status)
}

async function invokeManagePlayers(client: Client, body: Record<string, unknown>): Promise<{ icon?: string | null }> {
  const { data, error } = await client.functions.invoke('manage-players', { body })
  if (!error) return data
  if (error instanceof FunctionsFetchError || error instanceof FunctionsRelayError)
    throw new AppError('network', error.message, { cause: error })
  if (!(error instanceof FunctionsHttpError)) throw toAppError(error)
  const { status } = error.context as Response
  // An answer of the gateway may be not JSON
  const answer: { error?: unknown } | null = await (error.context as Response).json().catch(() => null)
  const message = typeof answer?.error === 'string' ? answer.error : error.message
  // The server did its part and says what is left, although the status is 502
  if (message === 'PLAYER_NOT_BLOCKED' || message === 'PLAYER_SESSIONS_OPEN')
    throw new AppError('server', message, { cause: error })
  throw toAppError(Object.assign(new Error(message, { cause: error }), { status }))
}

// A new id for every attempt: the user of a failed one may be left in Auth
export function newPlayerId(): ProfileId {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz023456789'
  return `player_${Array.from(crypto.getRandomValues(new Uint8Array(12)), (byte) => alphabet[byte % alphabet.length]).join('')}`
}

export async function createPlayer(client: Client, id: ProfileId, form: PlayerForm, password: string): Promise<void> {
  await invokeManagePlayers(client, { action: 'create', id, password, ...form })
}

export async function setPlayerPassword(client: Client, id: ProfileId, password: string): Promise<void> {
  await invokeManagePlayers(client, { action: 'set-password', id, password })
}

export async function archivePlayer(client: Client, id: ProfileId): Promise<void> {
  await invokeManagePlayers(client, { action: 'archive', id })
}

// Resolves to the new icon if somebody else has taken the old one, otherwise to null
export async function restorePlayer(client: Client, id: ProfileId, icons: string[]): Promise<string | null> {
  return (await invokeManagePlayers(client, { action: 'restore', id, icons })).icon ?? null
}
