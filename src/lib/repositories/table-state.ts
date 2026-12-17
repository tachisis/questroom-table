import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '../supabase/database.types.ts'
import { toAppError } from '../supabase/errors.ts'

export type TableState = Pick<
  Database['public']['Tables']['table_state']['Row'],
  'active_scene_id' | 'active_map_id' | 'scene_line_text' | 'updated_at'
>

export async function getTableState(client: SupabaseClient<Database>): Promise<TableState> {
  const { data, error, status } = await client
    .from('table_state')
    .select('active_scene_id, active_map_id, scene_line_text, updated_at')
    .eq('id', 1)
    .single()

  if (error) throw toAppError(error, status)
  return data
}
