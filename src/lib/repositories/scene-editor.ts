import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database, Tables, TablesInsert, TablesUpdate } from '../supabase/database.types.ts'
import { AppError, isWriteRefused, toAppError } from '../supabase/errors.ts'
import type { LocationPhoto } from './location-photos.ts'
import type { LocationMap, LocationRow } from './locations.ts'

// alias is the dossier alias (computed field public.alias(npcs)): shown when the full name is empty
export type SceneEditorNpc = Tables<'npcs'> & { alias: string }
export type SceneEditorNpcValues = Pick<
  SceneEditorNpc,
  'name' | 'alias' | 'occupation' | 'sleep' | 'hunger' | 'physical' | 'mental'
>
export type SceneEditorScene = Tables<'scenes'>
export type SceneEditorSnapshot = Tables<'scene_history_snapshots'>
export type SceneEditorPhoto = Tables<'scene_photos'>
export type SceneEditorSceneNpc = Tables<'scene_npcs'>
export type SceneEditorAssetBucket =
  'scene-photos' | 'location-maps' | 'location-photos' | 'portraits' | 'world-images' | 'handout-images'

export interface SceneEditorData {
  locations: LocationRow[]
  maps: LocationMap[]
  // By location id: whether «Материалы» list it, and the background to remove with it
  materials: Map<string, Pick<Tables<'location_materials'>, 'is_in_materials'>>
  npcs: SceneEditorNpc[]
  npcNotes: Map<string, string>
  scenes: SceneEditorScene[]
  photos: SceneEditorPhoto[]
  // The same in every scene of the location
  locationPhotos: LocationPhoto[]
  sceneNpcs: SceneEditorSceneNpc[]
  // NPCs in ambush: the same pairs as in sceneNpcs
  ambushes: SceneEditorSceneNpc[]
  sceneNotes: Map<string, string>
  snapshots: SceneEditorSnapshot[]
}

const KNOWN_SERVER_MESSAGES: [string, string][] = [
  ['Another scene is already active', 'На столе уже идёт активная сцена. Сначала заверши её на игровом столе.'],
  ['An active scene cannot be deleted', 'Активную сцену нельзя удалить. Сначала заверши её на игровом столе.'],
  ['Only a ready scene can be started', 'Запустить можно только готовую сцену.'],
  ['Only a completed scene can be restored', 'Восстановить можно только завершённую сцену.'],
  ['Scene history snapshot is missing', 'Снимок истории сцены не найден.'],
  ['Scene not found', 'Сцена не найдена.'],
  ['The location of this scene is deleted', 'Локация этой сцены удалена, восстановить её нельзя.'],
  ['An active scene cannot be copied', 'Активную сцену нельзя скопировать. Сначала заверши её на игровом столе.'],
  ['Choose a location for the copy', 'Выбери локацию для копии. Выбранной раньше уже нет.'],
  ['Location not found', 'Локация не найдена: её уже удалили.'],
  ['Missing location title', 'У локации должно быть название.'],
  ['Map not found', 'Карта не найдена: её уже удалили.'],
  ['Photo not found', 'Фото не найдено: его уже удалили.'],
  ['A completed scene keeps its photos', 'Сцена уже завершена, её фото остаются в ней.'],
  ['The file belongs to another location', 'У сцены уже другая локация. Попробуй ещё раз.'],
  ['The photo is not in the active scene', 'Этого фото уже нет на столе.'],
  ['There is no active scene on the table', 'Сначала запусти сцену.'],
  ['The handout is gone', 'Находка не найдена: её уже удалили.'],
  ['Only players in the game can get a handout', 'Кого-то из выбранных игроков уже нет в игре. Выбери ещё раз.'],
  ['Section not found', 'Раздел не найден: его уже удалили.'],
  ['This map is not on the table', 'Карта на столе уже другая. Фишка осталась на прежнем месте.'],
  ['Players do not see this map', 'Игроки не видят эту карту, указать на ней нельзя.'],
  ['The NPC is not in the scene', 'Этого NPC уже нет в сцене.'],
  ['MAP_LOCATION_IS_LIVE', 'В локации идёт сцена. Сохранить карту можно, когда она завершится.'],
  ['ACTIVE_SCENE_DEPENDENCY', 'Элемент используется в активной сцене. Сначала заверши сцену или убери его со стола.'],
]

// Preserves AppError.kind for the screen while translating Postgres constraints and RPC errors
export function toSceneEditorError(error: unknown, status?: number): AppError {
  const appError = toAppError(error, status)
  if (appError.kind === 'not-found') {
    return new AppError(
      'not-found',
      'Запись не найдена или недоступна для изменения. Обнови список и попробуй снова.',
      { cause: error },
    )
  }
  if (appError.kind !== 'server') return appError

  const fields = typeof error === 'object' && error !== null ? (error as { code?: unknown; message?: unknown }) : {}
  const code = typeof fields.code === 'string' ? fields.code : undefined
  const rawMessage = typeof fields.message === 'string' ? fields.message : appError.message

  for (const [needle, translated] of KNOWN_SERVER_MESSAGES) {
    if (rawMessage.includes(needle)) return new AppError('server', translated, { cause: error })
  }

  if (code === 'P0002') return new AppError('server', 'Сцена не найдена.', { cause: error })
  if (code === '23514') {
    const message =
      rawMessage.includes('npcs') ||
      rawMessage.includes('sleep') ||
      rawMessage.includes('hunger') ||
      rawMessage.includes('physical') ||
      rawMessage.includes('mental')
        ? 'Показатели NPC должны быть целыми числами от 1 до 10.'
        : 'Значение не соответствует ограничениям базы данных.'
    return new AppError('server', message, { cause: error })
  }
  if (code === '23502' || code === '22P02') {
    return new AppError('server', 'Некорректный формат данных или не заполнено обязательное поле.', { cause: error })
  }
  if (code === '23503') {
    return new AppError('server', 'Не получилось: запись используется в сценах или уже удалена.', {
      cause: error,
    })
  }

  return new AppError('server', 'Сервер отклонил запрос. Проверь корректность введённых данных.', { cause: error })
}

export async function unwrap<T>(result: PromiseLike<{ data: unknown; error: unknown; status: number }>): Promise<T> {
  const { data, error, status } = await result
  if (error) throw toSceneEditorError(error, status)
  if (data === null) throw new AppError('server', 'Сервер вернул пустой ответ.')
  return data as T
}

export async function run(result: PromiseLike<{ error: unknown; status: number }>): Promise<void> {
  const { error, status } = await result
  if (error) throw toSceneEditorError(error, status)
}

export async function loadSceneEditorData(client: SupabaseClient<Database>): Promise<SceneEditorData> {
  const [
    locations,
    maps,
    npcs,
    npcNotes,
    scenes,
    sceneNotes,
    snapshots,
    [photos, locationPhotos],
    sceneNpcs,
    ambushes,
    materials,
  ] = await Promise.all([
    unwrap<LocationRow[]>(client.from('locations').select('*').order('title')),
    unwrap<LocationMap[]>(client.from('location_maps').select('*').order('sort_order')),
    unwrap<SceneEditorNpc[]>(client.from('npcs').select('*, alias').order('name')),
    unwrap<Pick<Tables<'npc_notes'>, 'npc_id' | 'content'>[]>(client.from('npc_notes').select('npc_id, content')),
    unwrap<SceneEditorScene[]>(client.from('scenes').select('*').order('updated_at', { ascending: false })),
    unwrap<Pick<Tables<'scene_master_notes'>, 'scene_id' | 'content'>[]>(
      client.from('scene_master_notes').select('scene_id, content'),
    ),
    unwrap<SceneEditorSnapshot[]>(
      client.from('scene_history_snapshots').select('*').order('created_at', { ascending: false }),
    ),
    loadPhotos(client),
    unwrap<SceneEditorSceneNpc[]>(client.from('scene_npcs').select('*')),
    unwrap<SceneEditorSceneNpc[]>(client.from('scene_npc_ambush').select('*')),
    unwrap<Tables<'location_materials'>[]>(client.from('location_materials').select('*')),
  ])

  return {
    locations,
    maps,
    materials: new Map(materials.map((row) => [row.location_id, row])),
    npcs,
    npcNotes: new Map(npcNotes.map((note) => [note.npc_id, note.content])),
    scenes,
    photos,
    locationPhotos,
    sceneNpcs,
    ambushes,
    sceneNotes: new Map(sceneNotes.map((note) => [note.scene_id, note.content])),
    snapshots,
  }
}

// One after the other: a photo that moves to the location meanwhile is then read twice, not lost
async function loadPhotos(client: SupabaseClient<Database>): Promise<[SceneEditorPhoto[], LocationPhoto[]]> {
  const photos = await unwrap<SceneEditorPhoto[]>(client.from('scene_photos').select('*').order('sort_order'))
  const locationPhotos = await unwrap<LocationPhoto[]>(client.from('location_photos').select('*').order('sort_order'))
  const moved = new Set(locationPhotos.map((photo) => photo.id))
  return [photos.filter((photo) => !moved.has(photo.id)), locationPhotos]
}

export async function uploadSceneEditorAsset(
  client: SupabaseClient<Database>,
  bucket: SceneEditorAssetBucket,
  path: string,
  file: File,
): Promise<void> {
  const { error } = await client.storage.from(bucket).upload(path, file, {
    contentType: file.type,
    upsert: false,
  })
  if (error) throw toSceneEditorError(error)
}

export async function downloadSceneEditorAsset(
  client: SupabaseClient<Database>,
  bucket: SceneEditorAssetBucket,
  path: string,
): Promise<Blob> {
  const { data, error } = await client.storage.from(bucket).download(path)
  if (error) throw toSceneEditorError(error)
  return data
}

export async function removeSceneEditorAsset(
  client: SupabaseClient<Database>,
  bucket: SceneEditorAssetBucket,
  path: string,
): Promise<void> {
  const { error } = await client.storage.from(bucket).remove([path])
  if (error) throw toSceneEditorError(error)
}

// Name and alias are saved in one transaction: the server requires one of them
export async function saveSceneEditorNpc(
  client: SupabaseClient<Database>,
  id: string | null,
  values: SceneEditorNpcValues,
): Promise<SceneEditorNpc> {
  return unwrap<SceneEditorNpc>(
    client.rpc('save_scene_editor_npc', {
      p_id: id,
      p_name: values.name,
      p_alias: values.alias,
      p_occupation: values.occupation,
      p_sleep: values.sleep,
      p_hunger: values.hunger,
      p_physical: values.physical,
      p_mental: values.mental,
    }),
  )
}

export async function updateSceneEditorNpc(
  client: SupabaseClient<Database>,
  id: string,
  changes: TablesUpdate<'npcs'>,
): Promise<SceneEditorNpc> {
  return unwrap<SceneEditorNpc>(client.from('npcs').update(changes).eq('id', id).select('*, alias').single())
}

// A scene that still lists the NPC blocks the delete (scene_npcs restricts it)
export async function deleteSceneEditorNpc(client: SupabaseClient<Database>, id: string): Promise<void> {
  await run(client.from('npcs').delete().eq('id', id))
}

export async function addSceneEditorSceneNpc(
  client: SupabaseClient<Database>,
  sceneId: string,
  npcId: string,
): Promise<SceneEditorSceneNpc> {
  return unwrap<SceneEditorSceneNpc>(
    client.from('scene_npcs').insert({ scene_id: sceneId, npc_id: npcId }).select('*').single(),
  )
}

// Players do not see an NPC in ambush. Hiding also puts the NPC into the scene (docs/map.md, «Засада»).
export async function setNpcAmbush(
  client: SupabaseClient<Database>,
  sceneId: string,
  npcId: string,
  ambush: boolean,
): Promise<void> {
  await run(client.rpc('set_npc_ambush', { p_scene_id: sceneId, p_npc_id: npcId, p_ambush: ambush }))
}

export async function removeSceneEditorSceneNpc(
  client: SupabaseClient<Database>,
  sceneId: string,
  npcId: string,
): Promise<void> {
  await run(client.from('scene_npcs').delete().eq('scene_id', sceneId).eq('npc_id', npcId))
}

export async function createSceneEditorPhoto(
  client: SupabaseClient<Database>,
  values: TablesInsert<'scene_photos'>,
): Promise<SceneEditorPhoto> {
  return unwrap<SceneEditorPhoto>(client.from('scene_photos').insert(values).select('*').single())
}

export async function updateSceneEditorPhoto(
  client: SupabaseClient<Database>,
  id: string,
  changes: TablesUpdate<'scene_photos'>,
): Promise<SceneEditorPhoto> {
  return unwrap<SceneEditorPhoto>(client.from('scene_photos').update(changes).eq('id', id).select('*').single())
}

export async function deleteSceneEditorPhoto(client: SupabaseClient<Database>, id: string): Promise<void> {
  await run(client.from('scene_photos').delete().eq('id', id))
}

export async function saveSceneEditorNpcNotes(client: SupabaseClient<Database>, npcId: string, content: string) {
  await run(client.from('npc_notes').upsert({ npc_id: npcId, content }))
}

export async function createSceneEditorScene(
  client: SupabaseClient<Database>,
  values: TablesInsert<'scenes'>,
): Promise<SceneEditorScene> {
  return unwrap<SceneEditorScene>(client.from('scenes').insert(values).select('*').single())
}

export async function updateSceneEditorScene(
  client: SupabaseClient<Database>,
  id: string,
  changes: TablesUpdate<'scenes'>,
): Promise<SceneEditorScene> {
  return unwrap<SceneEditorScene>(client.from('scenes').update(changes).eq('id', id).select('*').single())
}

export async function saveSceneEditorSceneNotes(client: SupabaseClient<Database>, sceneId: string, content: string) {
  await run(client.from('scene_master_notes').upsert({ scene_id: sceneId, content }))
}

export async function startSceneEditorScene(client: SupabaseClient<Database>, sceneId: string): Promise<string> {
  return unwrap<string>(client.rpc('start_scene', { p_scene_id: sceneId }))
}

export async function restoreSceneEditorScene(client: SupabaseClient<Database>, sceneId: string): Promise<string> {
  return unwrap<string>(client.rpc('restore_scene', { p_scene_id: sceneId }))
}

export async function deleteSceneEditorScene(client: SupabaseClient<Database>, sceneId: string): Promise<string> {
  return unwrap<string>(client.rpc('delete_scene', { p_scene_id: sceneId }))
}

export interface SceneCopy {
  sceneId: string
  // Deleted since the completed scene ended
  missingMap: string | null
  missingNpcs: string[]
}

// Everything but the photos. locationId is only for a completed scene whose location is deleted.
export async function copySceneEditorScene(
  client: SupabaseClient<Database>,
  sceneId: string,
  locationId?: string,
): Promise<SceneCopy> {
  const copy = await unwrap<{ scene_id: string; missing_map: string | null; missing_npcs: string[] }>(
    client.rpc('copy_scene', { p_scene_id: sceneId, p_location_id: locationId }),
  )
  return { sceneId: copy.scene_id, missingMap: copy.missing_map, missingNpcs: copy.missing_npcs }
}

// Each copy has its own file: who may read or delete a photo is decided by the scene in its path.
// `id` is the id of the new photo. A retry passes the same one: what an attempt with a lost answer has written is
// found instead of being written again.
export async function copySceneEditorPhoto(
  client: SupabaseClient<Database>,
  photo: SceneEditorPhoto,
  sceneId: string,
  id: string,
): Promise<SceneEditorPhoto> {
  const written = await findSceneEditorPhoto(client, id)
  if (written) return written
  const blob = await downloadSceneEditorAsset(client, 'scene-photos', photo.storage_path)
  const extension = photo.storage_path.split('.').at(-1)
  const path = `scenes/${sceneId}/${id}.${extension}`
  const { error: uploadError } = await client.storage
    .from('scene-photos')
    .upload(path, new File([blob], `photo.${extension}`, { type: blob.type }), {
      contentType: blob.type,
      upsert: false,
    })
  if (uploadError && !isAlreadyUploaded(uploadError)) throw toSceneEditorError(uploadError)
  try {
    return await createSceneEditorPhoto(client, {
      id,
      scene_id: sceneId,
      storage_path: path,
      caption: photo.caption,
      hidden: photo.hidden,
      sort_order: photo.sort_order,
    })
  } catch (error) {
    // Without an answer the row may exist, and it needs its file
    if (isWriteRefused(error)) await removeSceneEditorAsset(client, 'scene-photos', path).catch(console.error)
    throw error
  }
}

async function findSceneEditorPhoto(client: SupabaseClient<Database>, id: string): Promise<SceneEditorPhoto | null> {
  const { data, error, status } = await client.from('scene_photos').select('*').eq('id', id).maybeSingle()
  if (error) throw toSceneEditorError(error, status)
  return data
}

export function isAlreadyUploaded(error: object): boolean {
  return 'statusCode' in error && String(error.statusCode) === '409'
}

// After delete_scene: its photos and the files that only the snapshot of a completed scene still held.
// The list comes from Storage, not from the editor: a photo may have been added on another device.
// Returns false when something is left.
export async function removeDeletedSceneFiles(
  client: SupabaseClient<Database>,
  sceneId: string,
  held: { mapPath: string | null; portraitPaths: string[] },
): Promise<boolean> {
  const removeAll = async (bucket: SceneEditorAssetBucket, paths: string[]) => {
    if (!paths.length) return
    const { error } = await client.storage.from(bucket).remove(paths)
    if (error) throw toSceneEditorError(error)
  }
  const results = await Promise.allSettled([
    (async () => {
      const { data, error } = await client.storage.from('scene-photos').list(`scenes/${sceneId}`, { limit: 1000 })
      if (error) throw toSceneEditorError(error)
      await removeAll(
        'scene-photos',
        data.map((file) => `scenes/${sceneId}/${file.name}`),
      )
    })(),
    // Storage itself refuses to remove a file that another snapshot holds
    (async () => {
      const { mapPath } = held
      if (!mapPath) return
      const used = await unwrap<unknown[]>(client.from('location_maps').select('id').eq('storage_path', mapPath))
      if (!used.length) await removeAll('location-maps', [mapPath])
    })(),
    (async () => {
      const { portraitPaths } = held
      if (!portraitPaths.length) return
      const used = await unwrap<{ portrait_path: string | null }[]>(
        client.from('npcs').select('portrait_path').in('portrait_path', portraitPaths),
      )
      const usedPaths = new Set(used.map((npc) => npc.portrait_path))
      await removeAll(
        'portraits',
        portraitPaths.filter((path) => !usedPaths.has(path)),
      )
    })(),
  ])
  for (const result of results) if (result.status === 'rejected') console.error(result.reason)
  return results.every((result) => result.status === 'fulfilled')
}
