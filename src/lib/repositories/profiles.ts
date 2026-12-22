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
  // Supabase login, lowercased
  email: string
}

// Everyone in the order of the lists. The grant covers only these columns: never select `auth_user_id`.
export async function listProfiles(client: SupabaseClient<Database>): Promise<Profile[]> {
  const { data, error, status } = await client.from('profiles').select('id, name, icon, email').order('position')
  if (error) throw toAppError(error, status)
  return data.map((profile) => ({ ...profile, email: profile.email.toLowerCase() }))
}
