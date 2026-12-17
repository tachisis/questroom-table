import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '../supabase/database.types.ts'
import { toAppError } from '../supabase/errors.ts'

// Profile id → Supabase login, lowercased. Only `id` and `email` are granted: never select `auth_user_id`.
export async function listProfileEmails(client: SupabaseClient<Database>): Promise<Record<string, string>> {
  const { data, error, status } = await client.from('profiles').select('id, email')
  if (error) throw toAppError(error, status)
  return Object.fromEntries(data.map((profile) => [profile.id, profile.email.toLowerCase()]))
}
