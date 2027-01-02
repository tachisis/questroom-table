import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '../supabase/database.types.ts'
import { toAppError } from '../supabase/errors.ts'

// 'master' is a role of the site; the ids of the players are data
export type ProfileId = string

export interface Profile {
  id: ProfileId
  name: string
  // A key of PROFILE_ICONS
  icon: string | null
  // The player's own icon instead of one from the set: the text of an SVG, shown only by ProfileIcon
  iconSvg?: string | null
  // Supabase login, lowercased
  email: string
  // Removed from the game: only a participant gets such profiles, for the names in the log and in old conversations
  isArchived?: boolean
}

// Who the database takes this request for; null: nobody in the game
export async function getCurrentProfileId(client: SupabaseClient<Database>): Promise<ProfileId | null> {
  const { data, error, status } = await client.rpc('current_profile_id')
  if (error) throw toAppError(error, status)
  return data
}

// Everyone in the order of the lists. The grant covers only these columns: never select `auth_user_id`.
export async function listProfiles(client: SupabaseClient<Database>): Promise<Profile[]> {
  const { data, error, status } = await client
    .from('profiles')
    .select('id, name, icon, icon_svg, email, archived_at')
    .order('position')
  if (error) throw toAppError(error, status)
  return data.map(({ archived_at, email, icon_svg, ...profile }) => ({
    ...profile,
    iconSvg: icon_svg,
    email: email.toLowerCase(),
    isArchived: Boolean(archived_at),
  }))
}
