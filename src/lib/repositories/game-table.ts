import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database, Tables } from '../supabase/database.types.ts'
import type { LocationPhoto } from './location-photos.ts'
import { AppError } from '../supabase/errors.ts'
import { getLocationReaders, nextOrder } from './locations.ts'
import { run, setNpcAmbush, toSceneEditorError, unwrap, type SceneEditorAssetBucket } from './scene-editor.ts'

type Client = SupabaseClient<Database>

// Only a completed scene may have lost its location, and the table shows ready and active ones
export type TableScene = Tables<'scenes'> & { location_id: string }
export type TableLocation = Tables<'locations'>
export type TableMap = Tables<'location_maps'>
// A photo of the scene or of its location: on the table they stand in one strip
export interface TablePhoto {
  id: string
  source: PhotoSource
  bucket: 'scene-photos' | 'location-photos'
  storage_path: string
  caption: string
  hidden: boolean
  sort_order: number
}
export type PhotoSource = 'scene' | 'location'
// alias comes from the dossier (computed field public.alias): shown when the full name is empty
export type TableNpc = Tables<'npcs'> & { alias: string }
export type TableCharacter = Tables<'characters'> & { alias: string }
export type TableRoll = Tables<'rolls'>
// What the players get of a photo added from the table: open large, only in the strip, or nothing yet
export type PhotoShow = 'open' | 'feed' | 'hidden'

export type HiddenRoll = Tables<'hidden_rolls'>
export type RollRequest = Tables<'roll_requests'>
export interface StatChange extends Tables<'stat_changes'> {
  stat: StatKey
}
// An NPC on the table as everyone sees it. The name of a hidden one reaches only the master.
export interface SceneNpc {
  id: string
  name: string
  portrait_path: string | null
  revealed: boolean
  // Players do not get NPCs in ambush at all, so this is only for the master
  ambush?: boolean
}
export type TableAssetBucket = SceneEditorAssetBucket

// Column names of the four stats, in display order; their names are in src/game/game.ts
export const STAT_KEYS = ['sleep', 'hunger', 'physical', 'mental'] as const
export type StatKey = (typeof STAT_KEYS)[number]

export const ROLL_LOG_LIMIT = 30
export const ROLL_LABEL_MAX_LENGTH = 40

// What a roll is for. With a stat the database also writes down the roller's value of it.
export interface RollLabel {
  text: string
  stat: StatKey | null
}
// A player who comes back to the table still sees what has just changed
const STAT_CHANGES_LIMIT = 50
export const STAT_REASON_MAX_LENGTH = 120

export interface ActiveSceneData {
  scene: TableScene
  location: TableLocation | null
  // Master: every map of the location. Player: RLS leaves the one on the table and maps opened in «Материалы».
  maps: TableMap[]
  // Photos of the scene, then of its location. Master: hidden ones too. Player: RLS leaves visible ones.
  photos: TablePhoto[]
  npcIdsOnTable: string[]
  // Master only: the ones among them that players do not see
  ambushNpcIds: string[]
  // Master only: who knows the location in «Материалы», null for everyone
  locationReaders: string[] | null
  // Player only: the master has the full rows of npcs
  playerNpcs: SceneNpc[]
}

export interface ReadyScene {
  scene: TableScene
  locationTitle: string
  mapCount: number
  photoCount: number
  npcCount: number
}

// null when the scene is gone or no longer readable (for a player: no longer active)
export async function loadActiveScene(
  client: Client,
  sceneId: string,
  isMaster: boolean,
): Promise<ActiveSceneData | null> {
  const {
    data: scene,
    error,
    status,
  } = await client.from('scenes').select('*').eq('id', sceneId).maybeSingle<TableScene>()
  if (error) throw toSceneEditorError(error, status)
  if (!scene) return null

  const [locations, maps, photos, sceneNpcs, ambushes, locationReaders, playerNpcs] = await Promise.all([
    unwrap<TableLocation[]>(client.from('locations').select('*').eq('id', scene.location_id)),
    unwrap<TableMap[]>(
      client.from('location_maps').select('*').eq('location_id', scene.location_id).order('sort_order'),
    ),
    listTablePhotos(client, scene.id),
    unwrap<{ npc_id: string }[]>(client.from('scene_npcs').select('npc_id').eq('scene_id', scene.id)),
    isMaster
      ? unwrap<{ npc_id: string }[]>(client.from('scene_npc_ambush').select('npc_id').eq('scene_id', scene.id))
      : [],
    isMaster ? getLocationReaders(client, scene.location_id) : [],
    isMaster ? [] : unwrap<SceneNpc[]>(client.rpc('list_scene_npcs')),
  ])

  return {
    scene,
    location: locations[0] ?? null,
    maps,
    photos,
    npcIdsOnTable: sceneNpcs.map((row) => row.npc_id),
    ambushNpcIds: ambushes.map((row) => row.npc_id),
    locationReaders,
    playerNpcs,
  }
}

// One statement: a photo that moves to the location meanwhile is in one of the lists, neither in both nor in none
async function listTablePhotos(client: Client, sceneId: string): Promise<TablePhoto[]> {
  const rows = await unwrap<
    { scene_photos: Tables<'scene_photos'>[]; locations: { location_photos: LocationPhoto[] } | null }[]
  >(
    client
      .from('scenes')
      .select('scene_photos!scene_photos_scene_id_fkey(*), locations(location_photos(*))')
      .eq('id', sceneId),
  )
  const inOrder = (a: TablePhoto, b: TablePhoto) => a.sort_order - b.sort_order
  const ofScene = (rows[0]?.scene_photos ?? []).map((photo): TablePhoto => ({
    ...photo,
    source: 'scene',
    bucket: 'scene-photos',
  }))
  const ofLocation = (rows[0]?.locations?.location_photos ?? []).map((photo): TablePhoto => ({
    ...photo,
    source: 'location',
    bucket: 'location-photos',
    hidden: !photo.is_open_to_players,
  }))
  return [...ofScene.sort(inOrder), ...ofLocation.sort(inOrder)]
}

// Master only: RLS gives players no rows, they get SceneNpc with the scene
export async function listTableNpcs(client: Client): Promise<TableNpc[]> {
  const npcs = await unwrap<TableNpc[]>(client.from('npcs').select('*, alias'))
  // Same key as the catalog: the full name, or the alias when there is none
  const key = (npc: TableNpc) => npc.name.trim() || npc.alias.trim()
  return npcs.sort((a, b) => key(a).localeCompare(key(b), 'ru', { sensitivity: 'base' }) || a.id.localeCompare(b.id))
}

export async function listTableCharacters(client: Client): Promise<TableCharacter[]> {
  return unwrap<TableCharacter[]>(client.from('characters').select('*, alias'))
}

// RLS: the master reads every player's notes, a player only their own
export async function listCharacterNotes(client: Client): Promise<Map<string, string>> {
  const rows = await unwrap<{ profile_id: string; content: string }[]>(
    client.from('character_notes').select('profile_id, content'),
  )
  return new Map(rows.map((row) => [row.profile_id, row.content]))
}

export async function saveCharacterNotes(client: Client, profileId: string, content: string): Promise<void> {
  await run(client.from('character_notes').upsert({ profile_id: profileId, content }))
}

export async function listNpcNotes(client: Client): Promise<Map<string, string>> {
  const rows = await unwrap<{ npc_id: string; content: string }[]>(client.from('npc_notes').select('npc_id, content'))
  return new Map(rows.map((row) => [row.npc_id, row.content]))
}

export async function saveNpcNotes(client: Client, npcId: string, content: string): Promise<void> {
  await run(client.from('npc_notes').upsert({ npc_id: npcId, content }))
}

export async function getSceneNotes(client: Client, sceneId: string): Promise<string> {
  const rows = await unwrap<{ content: string }[]>(
    client.from('scene_master_notes').select('content').eq('scene_id', sceneId),
  )
  return rows[0]?.content ?? ''
}

export async function saveSceneNotes(client: Client, sceneId: string, content: string): Promise<void> {
  await run(client.from('scene_master_notes').upsert({ scene_id: sceneId, content }))
}

export async function listRecentRolls(client: Client): Promise<TableRoll[]> {
  return unwrap<TableRoll[]>(
    client.from('rolls').select('*').order('created_at', { ascending: false }).limit(ROLL_LOG_LIMIT),
  )
}

// Closes the request in the same transaction; its own label wins over the given one.
// The id comes from the browser: the same roll sent again gives back the one already written
export async function recordRoll(
  client: Client,
  roll: { id: string; value: number; label: RollLabel | null; requestId: string | null; sceneId?: string | null },
): Promise<TableRoll> {
  return unwrap<TableRoll>(
    client.rpc('record_roll', {
      p_id: roll.id,
      p_value: roll.value,
      p_label: roll.label?.text,
      p_stat: roll.label?.stat ?? undefined,
      p_request_id: roll.requestId ?? undefined,
      p_scene_id: roll.sceneId ?? undefined,
    }),
  )
}

// Master: every open request. Player: RLS leaves only their own.
export async function listRollRequests(client: Client): Promise<RollRequest[]> {
  return unwrap<RollRequest[]>(client.from('roll_requests').select('*').order('created_at'))
}

export async function requestRolls(client: Client, profileIds: string[], label: RollLabel) {
  await run(
    client.rpc('request_rolls', {
      p_profile_ids: profileIds,
      p_label: label.text,
      p_stat: label.stat ?? undefined,
    }),
  )
}

export async function cancelRollRequests(client: Client, requestIds: string[]) {
  await run(client.from('roll_requests').delete().in('id', requestIds))
}

// The master's rolls nobody else knows about
export async function listHiddenRolls(client: Client): Promise<HiddenRoll[]> {
  return unwrap<HiddenRoll[]>(client.from('hidden_rolls').select('*').order('created_at', { ascending: false }))
}

export async function createHiddenRoll(client: Client, value: number, label: RollLabel | null): Promise<HiddenRoll> {
  return unwrap<HiddenRoll>(client.from('hidden_rolls').insert({ value, label: label?.text }).select('*').single())
}

export async function revealHiddenRoll(client: Client, id: string): Promise<TableRoll> {
  return unwrap<TableRoll>(client.rpc('reveal_hidden_roll', { p_id: id }))
}

// Scenes the master can start from the waiting screen, newest first
export async function listReadyScenes(client: Client): Promise<ReadyScene[]> {
  const [scenes, locations, maps, photos, locationPhotos, sceneNpcs] = await Promise.all([
    unwrap<TableScene[]>(
      client.from('scenes').select('*').eq('status', 'ready').order('created_at', { ascending: false }),
    ),
    unwrap<Pick<TableLocation, 'id' | 'title'>[]>(client.from('locations').select('id, title')),
    unwrap<Pick<TableMap, 'location_id'>[]>(client.from('location_maps').select('location_id')),
    unwrap<{ scene_id: string }[]>(client.from('scene_photos').select('scene_id')),
    unwrap<{ location_id: string }[]>(client.from('location_photos').select('location_id')),
    unwrap<{ scene_id: string }[]>(client.from('scene_npcs').select('scene_id')),
  ])
  const titles = new Map(locations.map((location) => [location.id, location.title]))
  const count = <T>(rows: T[], matches: (row: T) => boolean) => rows.filter(matches).length

  return scenes.map((scene) => ({
    scene,
    locationTitle: titles.get(scene.location_id) ?? '',
    mapCount: count(maps, (map) => map.location_id === scene.location_id),
    photoCount:
      count(photos, (photo) => photo.scene_id === scene.id) +
      count(locationPhotos, (photo) => photo.location_id === scene.location_id),
    npcCount: count(sceneNpcs, (row) => row.scene_id === scene.id),
  }))
}

export async function startTableScene(client: Client, sceneId: string): Promise<void> {
  await run(client.rpc('start_scene', { p_scene_id: sceneId }))
}

export async function completeTableScene(client: Client): Promise<void> {
  await run(client.rpc('complete_active_scene'))
}

// The trigger on scenes copies the map and the scene line into table_state for everyone
export async function selectSceneMap(client: Client, sceneId: string, mapId: string): Promise<void> {
  await run(client.from('scenes').update({ selected_map_id: mapId }).eq('id', sceneId))
}

export async function saveScenePlayers(client: Client, sceneId: string, playerIds: string[] | null): Promise<void> {
  await run(client.from('scenes').update({ player_ids: playerIds }).eq('id', sceneId))
}

export async function saveSceneLine(client: Client, sceneId: string, text: string): Promise<void> {
  await run(client.from('scenes').update({ scene_line_text: text }).eq('id', sceneId))
}

export async function addSceneNpc(client: Client, sceneId: string, npcId: string): Promise<void> {
  // Already on the table (added from another device) is not an error
  await run(
    client
      .from('scene_npcs')
      .upsert({ scene_id: sceneId, npc_id: npcId }, { onConflict: 'scene_id,npc_id', ignoreDuplicates: true }),
  )
}

export async function setSceneNpcAmbush(
  client: Client,
  sceneId: string,
  npcId: string,
  ambush: boolean,
): Promise<void> {
  await setNpcAmbush(client, sceneId, npcId, ambush)
}

export async function removeSceneNpc(client: Client, sceneId: string, npcId: string): Promise<void> {
  await run(client.from('scene_npcs').delete().eq('scene_id', sceneId).eq('npc_id', npcId))
}

export async function setScenePhotoHidden(client: Client, photoId: string, hidden: boolean): Promise<void> {
  // No row: the photo has just moved to the location. Silence would leave it open while the master thinks it is hidden.
  const rows = await unwrap<{ id: string }[]>(
    client.from('scene_photos').update({ hidden }).eq('id', photoId).select('id'),
  )
  if (!rows.length) {
    throw new AppError('not-found', 'Фото уже перенесли в локацию или удалили. Проверь, видят ли его игроки.')
  }
}

export async function createScenePhoto(
  client: Client,
  sceneId: string,
  file: File,
  photos: TablePhoto[],
  hidden: boolean,
): Promise<string> {
  const photoId = crypto.randomUUID()
  const extension = file.type === 'image/webp' ? 'webp' : 'jpg'
  const path = `scenes/${sceneId}/${photoId}.${extension}`
  const { error: uploadError } = await client.storage
    .from('scene-photos')
    .upload(path, file, { contentType: file.type, upsert: false })
  if (uploadError) throw toSceneEditorError(uploadError)

  try {
    await run(
      client.from('scene_photos').insert({
        id: photoId,
        scene_id: sceneId,
        storage_path: path,
        caption: '',
        hidden,
        sort_order: nextOrder(photos),
      }),
    )
  } catch (error) {
    // Without the row nothing points at the file: remove it, ignoring a second failure
    await client.storage.from('scene-photos').remove([path])
    throw error
  }
  return photoId
}

// null takes the photo off everyone's screen. Showing also opens a hidden photo to players.
export async function showScenePhoto(client: Client, photoId: string | null): Promise<void> {
  await run(client.rpc('show_scene_photo', { p_photo_id: photoId }))
}

export async function setNpcRevealed(client: Client, npcId: string, revealed: boolean): Promise<void> {
  await run(client.from('npcs').update({ revealed }).eq('id', npcId))
}

export async function setCharacterStat(
  client: Client,
  profileId: string,
  stat: StatKey,
  value: number,
  reason: string,
): Promise<void> {
  await run(client.rpc('set_player_stat', { p_profile_id: profileId, p_stat: stat, p_value: value, p_reason: reason }))
}

// RLS: a player reads only their own changes. The latest ones, oldest first. No time limit in the query:
// the clock of the device may be wrong, and a fresh change must arrive anyway.
export async function listRecentStatChanges(client: Client): Promise<StatChange[]> {
  const latest = await unwrap<StatChange[]>(
    client.from('stat_changes').select('*').order('created_at', { ascending: false }).limit(STAT_CHANGES_LIMIT),
  )
  return latest.reverse()
}

export async function setNpcStat(client: Client, npcId: string, stat: StatKey, value: number): Promise<void> {
  await run(client.rpc('set_npc_stat', { p_npc_id: npcId, p_stat: stat, p_value: value }))
}

export async function adjustPlayerStat(
  client: Client,
  profileIds: string[],
  stat: StatKey,
  delta: 1 | -1,
  reason: string,
): Promise<void> {
  await run(
    client.rpc('adjust_player_stat', { p_profile_ids: profileIds, p_stat: stat, p_delta: delta, p_reason: reason }),
  )
}

export async function downloadTableAsset(client: Client, bucket: TableAssetBucket, path: string): Promise<Blob> {
  const { data, error } = await client.storage.from(bucket).download(path)
  if (error) throw toSceneEditorError(error)
  return data
}
