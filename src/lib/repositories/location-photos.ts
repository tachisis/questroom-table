// Photos of a location: the same in every scene of it, next to the photos of the scene (docs/materials.md)
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database, Tables, TablesUpdate } from '../supabase/database.types.ts'
import { isWriteRefused } from '../supabase/errors.ts'
import { imageExtension, nextOrder, removeOldAsset } from './locations.ts'
import {
  downloadSceneEditorAsset,
  isAlreadyUploaded,
  removeSceneEditorAsset,
  run,
  toSceneEditorError,
  unwrap,
  uploadSceneEditorAsset,
} from './scene-editor.ts'

type Client = SupabaseClient<Database>
export type LocationPhoto = Tables<'location_photos'>

// Players do not see a new photo until the master opens it. `photos` are the ones the location has already.
export async function addLocationPhoto(
  client: Client,
  locationId: string,
  file: File,
  photos: { sort_order: number }[],
): Promise<LocationPhoto> {
  const id = crypto.randomUUID()
  const path = `locations/${locationId}/${id}.${imageExtension(file)}`
  await uploadSceneEditorAsset(client, 'location-photos', path, file)
  try {
    return await unwrap<LocationPhoto>(
      client
        .from('location_photos')
        .insert({ id, location_id: locationId, storage_path: path, sort_order: nextOrder(photos) })
        .select('*')
        .single(),
    )
  } catch (error) {
    if (isWriteRefused(error)) await removeSceneEditorAsset(client, 'location-photos', path).catch(console.error)
    throw error
  }
}

export async function updateLocationPhoto(
  client: Client,
  id: string,
  changes: Pick<TablesUpdate<'location_photos'>, 'caption' | 'sort_order'>,
): Promise<LocationPhoto> {
  return unwrap<LocationPhoto>(client.from('location_photos').update(changes).eq('id', id).select('*').single())
}

export async function setLocationPhotoOpen(client: Client, id: string, isOpen: boolean): Promise<void> {
  await run(client.rpc('set_location_photo_access', { p_photo_id: id, p_is_open: isOpen }))
}

// Large for everyone at the table. showScenePhoto(null) takes it away.
export async function showLocationPhoto(client: Client, id: string): Promise<void> {
  await run(client.rpc('show_location_photo', { p_photo_id: id }))
}

// Resolves to false when only the file stayed in Storage
export async function deleteLocationPhoto(
  client: Client,
  photo: Pick<LocationPhoto, 'id' | 'storage_path'>,
): Promise<boolean> {
  await run(client.from('location_photos').delete().eq('id', photo.id))
  return removeOldAsset(client, 'location-photos', photo.storage_path)
}

// The photo keeps its id and caption. Players go on seeing it only if they see it in the active scene now.
// Who may read a file is decided by its folder, so the file is copied first, and the old one goes last.
export async function moveScenePhotoToLocation(
  client: Client,
  photo: Pick<Tables<'scene_photos'>, 'id' | 'storage_path'>,
  locationId: string,
): Promise<{ photo: LocationPhoto; isClean: boolean }> {
  const path = `locations/${locationId}/${photo.id}.${photo.storage_path.split('.').at(-1)}`
  const blob = await downloadSceneEditorAsset(client, 'scene-photos', photo.storage_path)
  const { error } = await client.storage
    .from('location-photos')
    .upload(path, blob, { contentType: blob.type, upsert: false })
  if (error && !isAlreadyUploaded(error)) throw toSceneEditorError(error)
  try {
    const move = () =>
      unwrap<LocationPhoto>(client.rpc('move_scene_photo_to_location', { p_photo_id: photo.id, p_storage_path: path }))
    // After a lost answer the photo may have moved already, and the scene has nothing left to press again.
    // The repeat returns the moved photo, so that its old file is removed as well.
    const moved = await move().catch((error) => {
      if (isWriteRefused(error)) throw error
      return move()
    })
    return { photo: moved, isClean: await removeOldAsset(client, 'scene-photos', photo.storage_path) }
  } catch (cause) {
    if (isWriteRefused(cause)) await removeSceneEditorAsset(client, 'location-photos', path).catch(console.error)
    throw cause
  }
}
