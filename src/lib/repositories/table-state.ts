import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '../supabase/database.types.ts'
import { toAppError } from '../supabase/errors.ts'

export type TableState = Pick<
  Database['public']['Tables']['table_state']['Row'],
  'active_scene_id' | 'active_map_id' | 'scene_line_text' | 'updated_at'
>

// null: a scene is on the table, and this participant does not play in it. For them it is an empty table.
export async function getTableState(client: SupabaseClient<Database>): Promise<TableState | null> {
  const { data, error, status } = await client
    .from('table_state')
    .select('active_scene_id, active_map_id, scene_line_text, updated_at')
    .eq('id', 1)
    .maybeSingle()

  if (error) throw toAppError(error, status)
  return data
}

// The table as it would be with this scene on it («Глазами игрока», docs/view-as-player.md). The database lets the
// scene be read as if it had been started; null: the player does not play in it, or it is gone
export async function getPreviewedTableState(
  client: SupabaseClient<Database>,
  sceneId: string,
): Promise<TableState | null> {
  const { data, error, status } = await client
    .from('scenes')
    .select('active_scene_id:id, active_map_id:selected_map_id, scene_line_text, updated_at')
    .eq('id', sceneId)
    .maybeSingle()

  if (error) throw toAppError(error, status)
  return data
}
