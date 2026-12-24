// Locations with their maps: one record for «Материалы», the scene editor and the table (docs/materials.md)
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database, Json, Tables, TablesInsert, TablesUpdate } from '../supabase/database.types.ts'
import { isWriteRefused } from '../supabase/errors.ts'
import type { LocationPhoto } from './location-photos.ts'
import {
  removeSceneEditorAsset,
  run,
  unwrap,
  uploadSceneEditorAsset,
  type SceneEditorAssetBucket,
} from './scene-editor.ts'

type Client = SupabaseClient<Database>
export type LocationRow = Tables<'locations'>
export type LocationMap = Tables<'location_maps'>

export interface MaterialLocation {
  id: string
  title: string
  description: string
  isOpen: boolean
  // Only what the participant may see: a player gets no closed maps or photos
  maps: LocationMap[]
  photos: LocationPhoto[]
  // Always empty for a player
  notes: string
}

// Ready and active scenes hold the location and its maps; completed ones do not
export type LocationScene = Pick<Tables<'scenes'>, 'id' | 'title' | 'location_id' | 'selected_map_id'> & {
  status: 'ready' | 'active' | 'completed'
}

export interface LocationTexts {
  title: string
  description: string
  notes: string
}

type MaterialRow = Tables<'location_materials'> & {
  locations: {
    title: string
    location_maps: LocationMap[]
    location_photos: LocationPhoto[]
    location_master_notes: { content: string } | null
  }
}

// Recently edited first. RLS decides which locations and maps come: closed ones do not reach a player at all.
// A player can also read the closed map that is on the table now, but «Материалы» lists only the open ones
export async function listMaterialLocations(client: Client, isMaster: boolean): Promise<MaterialLocation[]> {
  const rows = await unwrap<MaterialRow[]>(
    client
      .from('location_materials')
      .select('*, locations(title, location_maps(*), location_photos(*), location_master_notes(content))')
      .order('updated_at', { ascending: false })
      .order('location_id'),
  )
  return rows.map((row) => ({
    id: row.location_id,
    title: row.locations.title,
    description: row.description,
    isOpen: row.is_open_to_players,
    maps: visibleInOrder(row.locations.location_maps, isMaster),
    photos: visibleInOrder(row.locations.location_photos, isMaster),
    notes: row.locations.location_master_notes?.content ?? '',
  }))
}

function visibleInOrder<T extends { is_open_to_players: boolean; sort_order: number }>(
  items: T[],
  isMaster: boolean,
): T[] {
  return items.filter((item) => isMaster || item.is_open_to_players).sort((a, b) => a.sort_order - b.sort_order)
}

export async function listLocationScenes(client: Client): Promise<LocationScene[]> {
  return unwrap<LocationScene[]>(
    client.from('scenes').select('id, title, status, location_id, selected_map_id').order('title'),
  )
}

// Creates the location when id is null. Returns its id.
export async function saveLocation(client: Client, id: string | null, texts: LocationTexts): Promise<string> {
  return unwrap<string>(
    client.rpc('save_location', {
      p_id: id,
      p_title: texts.title,
      p_description: texts.description,
      p_notes: texts.notes,
    }),
  )
}

export async function setLocationOpen(client: Client, id: string, isOpen: boolean): Promise<void> {
  await updateLocationMaterials(client, id, { is_open_to_players: isOpen })
}

export async function isLocationHiddenInMaterials(client: Client, id: string): Promise<boolean> {
  const row = await unwrap<Pick<Tables<'location_materials'>, 'is_open_to_players'>>(
    client.from('location_materials').select('is_open_to_players').eq('location_id', id).single(),
  )
  return !row.is_open_to_players
}

export async function setLocationMapOpen(client: Client, mapId: string, isOpen: boolean): Promise<void> {
  await run(client.rpc('set_location_map_access', { p_map_id: mapId, p_is_open: isOpen }))
}

// What players do not see yet in the scene that is about to start
export interface HiddenSceneParts {
  // The start opens it
  location: { id: string; title: string; isOpen: boolean }
  // The closed map of the scene: without the master it stays closed
  closedMap: { id: string; label: string } | null
}

// null when there is nothing to tell, or the scene has lost its location: the start itself explains that
export async function getHiddenSceneParts(client: Client, sceneId: string): Promise<HiddenSceneParts | null> {
  const scene = await unwrap<Pick<Tables<'scenes'>, 'location_id' | 'selected_map_id'>>(
    client.from('scenes').select('location_id, selected_map_id').eq('id', sceneId).single(),
  )
  if (!scene.location_id) return null
  const row = await unwrap<MaterialRow>(
    client
      .from('location_materials')
      .select('*, locations(title, location_maps(*))')
      .eq('location_id', scene.location_id)
      .single(),
  )
  const map = row.locations.location_maps.find((item) => item.id === scene.selected_map_id && !item.is_open_to_players)
  if (row.is_open_to_players && !map) return null
  return {
    location: { id: row.location_id, title: row.locations.title, isOpen: row.is_open_to_players },
    closedMap: map ? { id: map.id, label: map.label } : null,
  }
}

async function updateLocationMaterials(client: Client, id: string, changes: TablesUpdate<'location_materials'>) {
  await unwrap(client.from('location_materials').update(changes).eq('location_id', id).select('location_id').single())
}

// file is null to remove the picture. Resolves to false when only the cleanup of the old file failed.
// Files are never overwritten: the new file first, then the record, then the old file (docs/decisions.md, 2026-12-15)
export async function replaceAsset(
  client: Client,
  bucket: 'world-images' | 'handout-images',
  folder: string,
  previousPath: string | null,
  file: File | null,
  saveRecord: (path: string | null) => Promise<void>,
): Promise<boolean> {
  const path = file ? `${folder}/${crypto.randomUUID()}.${imageExtension(file)}` : null
  if (file && path) await uploadSceneEditorAsset(client, bucket, path, file)
  try {
    await saveRecord(path)
  } catch (error) {
    if (path && isWriteRefused(error)) await removeSceneEditorAsset(client, bucket, path).catch(console.error)
    throw error
  }
  return removeOldAsset(client, bucket, previousPath)
}

export async function removeOldAsset(
  client: Client,
  bucket: SceneEditorAssetBucket,
  path: string | null,
): Promise<boolean> {
  if (!path) return true
  try {
    await removeSceneEditorAsset(client, bucket, path)
    return true
  } catch (error) {
    console.error(error)
    return false
  }
}

export function imageExtension(file: File): string {
  return file.type === 'image/webp' ? 'webp' : file.type === 'image/png' ? 'png' : 'jpg'
}

// After a deletion the count repeats an existing number, so take the largest «Карта N» instead
export function nextMapLabel(maps: LocationMap[]): string {
  return `Карта ${Math.max(0, ...maps.map((map) => Number(/^Карта (\d+)$/.exec(map.label)?.[1] ?? 0))) + 1}`
}

export function nextOrder(items: { sort_order: number }[]): number {
  return Math.max(-1, ...items.map((item) => item.sort_order)) + 1
}

// The maps or photos whose sort_order changes when one swaps places with its neighbour.
// Numbers follow positions, so equal or sparse values become 0, 1, 2…
export function reorderItems<T extends { id: string; sort_order: number }>(
  items: T[],
  id: string,
  direction: -1 | 1,
): T[] {
  const ordered = [...items]
  const index = ordered.findIndex((item) => item.id === id)
  const target = index + direction
  if (index < 0 || target < 0 || target >= ordered.length) return []
  ;[ordered[index], ordered[target]] = [ordered[target], ordered[index]]
  return ordered
    .map((item, order) => ({ ...item, sort_order: order }))
    .filter((item) => item.sort_order !== items.find((old) => old.id === item.id)?.sort_order)
}

// The file first, then the record: a map without a file would be an empty frame on the table
export async function addLocationMap(client: Client, locationId: string, file: File, maps: LocationMap[]) {
  const id = crypto.randomUUID()
  const path = `locations/${locationId}/${id}.${imageExtension(file)}`
  await uploadSceneEditorAsset(client, 'location-maps', path, file)
  try {
    return await createLocationMap(client, {
      id,
      location_id: locationId,
      label: nextMapLabel(maps),
      storage_path: path,
      sort_order: nextOrder(maps),
    })
  } catch (error) {
    if (isWriteRefused(error)) await removeSceneEditorAsset(client, 'location-maps', path).catch(console.error)
    throw error
  }
}

// The elements of a drawn map: what they mean only the map editor knows
export async function getMapDrawing(client: Client, mapId: string): Promise<Json[]> {
  const row = await unwrap<{ elements: Json[] }>(
    client.from('location_map_drawings').select('elements').eq('map_id', mapId).single(),
  )
  return row.elements
}

export interface DrawnMap {
  mapId: string
  locationId: string
  label: string
  elements: Json
  // The picture that this save replaces
  previousPath: string | null
}

// Creates the map or replaces its picture. `uncertainPaths` belongs to the caller and lives through its attempts: files
// of saves that got no answer are there, one of them may be the current picture until the next save succeeds.
export async function saveDrawnMap(
  client: Client,
  { mapId, locationId, label, elements, previousPath }: DrawnMap,
  file: File,
  uncertainPaths: string[],
): Promise<LocationMap> {
  const path = `locations/${locationId}/${crypto.randomUUID()}.${imageExtension(file)}`
  await uploadSceneEditorAsset(client, 'location-maps', path, file)
  let map: LocationMap
  try {
    map = await unwrap<LocationMap>(
      client.rpc('save_drawn_map', {
        p_map_id: mapId,
        p_location_id: locationId,
        p_label: label,
        p_storage_path: path,
        p_elements: elements,
      }),
    )
  } catch (error) {
    if (isWriteRefused(error)) await removeOldAsset(client, 'location-maps', path)
    else uncertainPaths.push(path)
    throw error
  }
  // A picture that history shows stays: the server does not let it go
  for (const old of [previousPath, ...uncertainPaths.splice(0)]) await removeOldAsset(client, 'location-maps', old)
  return map
}

export async function createLocationMap(client: Client, values: TablesInsert<'location_maps'>): Promise<LocationMap> {
  return unwrap<LocationMap>(client.from('location_maps').insert(values).select('*').single())
}

export async function updateLocationMap(
  client: Client,
  id: string,
  changes: TablesUpdate<'location_maps'>,
): Promise<LocationMap> {
  return unwrap<LocationMap>(client.from('location_maps').update(changes).eq('id', id).select('*').single())
}

export async function deleteLocationMap(client: Client, id: string): Promise<void> {
  await run(client.from('location_maps').delete().eq('id', id))
}

// The maps and photos go with it (on delete cascade); a ready or active scene in the location blocks the delete.
// Resolves to false when only the cleanup of the files failed. Storage keeps a map that «История» still shows.
export async function deleteLocation(client: Client, { id, maps, photos }: MaterialLocation): Promise<boolean> {
  await run(client.from('locations').delete().eq('id', id))
  const removed = await Promise.all([
    ...maps.map((map) => removeOldAsset(client, 'location-maps', map.storage_path)),
    ...photos.map((photo) => removeOldAsset(client, 'location-photos', photo.storage_path)),
  ])
  return removed.every(Boolean)
}
