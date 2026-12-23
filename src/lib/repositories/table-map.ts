// The map on the table: tokens and «look here» (docs/map.md)
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database, Tables } from '../supabase/database.types.ts'
import { toSceneEditorError } from './scene-editor.ts'

type Client = SupabaseClient<Database>

export type MapToken = Tables<'map_tokens'>

// A place on the map: fractions of the width and the height of the picture
export interface MapPoint {
  x: number
  y: number
}

// Whose token it is
export type TokenOwner = { kind: 'profile'; id: string } | { kind: 'npc'; id: string }

export function tokenOwner(token: Pick<MapToken, 'profile_id' | 'npc_id'>): TokenOwner {
  return token.npc_id ? { kind: 'npc', id: token.npc_id } : { kind: 'profile', id: token.profile_id ?? '' }
}

// RLS: a player gets the visible map of the active scene, without NPCs in ambush
export async function listMapTokens(client: Client, sceneId: string, mapId: string): Promise<MapToken[]> {
  const { data, error, status } = await client
    .from('map_tokens')
    .select('*')
    .eq('scene_id', sceneId)
    .eq('map_id', mapId)
    .order('id')
  if (error) throw toSceneEditorError(error, status)
  return data
}

export async function placeMapToken(
  client: Client,
  mapId: string,
  owner: TokenOwner,
  x: number,
  y: number,
): Promise<MapToken> {
  const { data, error, status } = await client.rpc('place_map_token', {
    p_map_id: mapId,
    p_profile_id: owner.kind === 'profile' ? owner.id : null,
    p_npc_id: owner.kind === 'npc' ? owner.id : null,
    p_x: x,
    p_y: y,
  })
  if (error) throw toSceneEditorError(error, status)
  return data
}

export async function removeMapToken(
  client: Client,
  { sceneId, mapId }: { sceneId: string; mapId: string },
  owner: TokenOwner,
): Promise<void> {
  const { error, status } = await client
    .from('map_tokens')
    .delete()
    .eq('scene_id', sceneId)
    .eq('map_id', mapId)
    .eq(owner.kind === 'npc' ? 'npc_id' : 'profile_id', owner.id)
  if (error) throw toSceneEditorError(error, status)
}

export async function pointAtMap(client: Client, mapId: string, pointId: string, x: number, y: number): Promise<void> {
  const { error, status } = await client.rpc('point_at_map', { p_map_id: mapId, p_point_id: pointId, p_x: x, p_y: y })
  if (error) throw toSceneEditorError(error, status)
}
