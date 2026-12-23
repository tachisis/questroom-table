import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database, Tables, TablesInsert, TablesUpdate } from '../supabase/database.types.ts'
import { AppError, toAppError } from '../supabase/errors.ts'

export type SceneEditorLocation = Tables<'locations'>
export type SceneEditorMap = Tables<'location_maps'>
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
export type SceneEditorAssetBucket = 'scene-photos' | 'location-maps' | 'portraits'

export interface SceneEditorData {
  locations: SceneEditorLocation[]
  maps: SceneEditorMap[]
  npcs: SceneEditorNpc[]
  npcNotes: Map<string, string>
  scenes: SceneEditorScene[]
  photos: SceneEditorPhoto[]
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
  ['This map is not on the table', 'Карта на столе уже другая. Фишка осталась на прежнем месте.'],
  ['Players do not see this map', 'Игроки не видят эту карту, указать на ней нельзя.'],
  ['The NPC is not in the scene', 'Этого NPC уже нет в сцене.'],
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

async function unwrap<T>(result: PromiseLike<{ data: unknown; error: unknown; status: number }>): Promise<T> {
  const { data, error, status } = await result
  if (error) throw toSceneEditorError(error, status)
  if (data === null) throw new AppError('server', 'Сервер вернул пустой ответ.')
  return data as T
}

async function run(result: PromiseLike<{ error: unknown; status: number }>): Promise<void> {
  const { error, status } = await result
  if (error) throw toSceneEditorError(error, status)
}

export async function loadSceneEditorData(client: SupabaseClient<Database>): Promise<SceneEditorData> {
  const [locations, maps, npcs, npcNotes, scenes, sceneNotes, snapshots, photos, sceneNpcs, ambushes] =
    await Promise.all([
      unwrap<SceneEditorLocation[]>(client.from('locations').select('*').order('title')),
      unwrap<SceneEditorMap[]>(client.from('location_maps').select('*').order('sort_order')),
      unwrap<SceneEditorNpc[]>(client.from('npcs').select('*, alias').order('name')),
      unwrap<Pick<Tables<'npc_notes'>, 'npc_id' | 'content'>[]>(client.from('npc_notes').select('npc_id, content')),
      unwrap<SceneEditorScene[]>(client.from('scenes').select('*').order('updated_at', { ascending: false })),
      unwrap<Pick<Tables<'scene_master_notes'>, 'scene_id' | 'content'>[]>(
        client.from('scene_master_notes').select('scene_id, content'),
      ),
      unwrap<SceneEditorSnapshot[]>(
        client.from('scene_history_snapshots').select('*').order('created_at', { ascending: false }),
      ),
      unwrap<SceneEditorPhoto[]>(client.from('scene_photos').select('*').order('sort_order')),
      unwrap<SceneEditorSceneNpc[]>(client.from('scene_npcs').select('*')),
      unwrap<SceneEditorSceneNpc[]>(client.from('scene_npc_ambush').select('*')),
    ])

  return {
    locations,
    maps,
    npcs,
    npcNotes: new Map(npcNotes.map((note) => [note.npc_id, note.content])),
    scenes,
    photos,
    sceneNpcs,
    ambushes,
    sceneNotes: new Map(sceneNotes.map((note) => [note.scene_id, note.content])),
    snapshots,
  }
}

export async function createSceneEditorLocation(
  client: SupabaseClient<Database>,
  title: string,
): Promise<SceneEditorLocation> {
  return unwrap<SceneEditorLocation>(client.from('locations').insert({ title }).select('*').single())
}

export async function updateSceneEditorLocation(
  client: SupabaseClient<Database>,
  id: string,
  changes: TablesUpdate<'locations'>,
): Promise<SceneEditorLocation> {
  return unwrap<SceneEditorLocation>(client.from('locations').update(changes).eq('id', id).select('*').single())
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

export async function createSceneEditorMap(
  client: SupabaseClient<Database>,
  values: TablesInsert<'location_maps'>,
): Promise<SceneEditorMap> {
  return unwrap<SceneEditorMap>(client.from('location_maps').insert(values).select('*').single())
}

export async function updateSceneEditorMap(
  client: SupabaseClient<Database>,
  id: string,
  changes: TablesUpdate<'location_maps'>,
): Promise<SceneEditorMap> {
  return unwrap<SceneEditorMap>(client.from('location_maps').update(changes).eq('id', id).select('*').single())
}

export async function deleteSceneEditorMap(client: SupabaseClient<Database>, id: string): Promise<void> {
  await run(client.from('location_maps').delete().eq('id', id))
}

// The location's maps go with it (on delete cascade); a scene that still uses the location blocks the delete
export async function deleteSceneEditorLocation(client: SupabaseClient<Database>, id: string): Promise<void> {
  await run(client.from('locations').delete().eq('id', id))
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
