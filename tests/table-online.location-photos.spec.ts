import type { SupabaseClient } from '@supabase/supabase-js'
import type { Page } from '@playwright/test'
import type { Database } from '../src/lib/supabase/database.types.ts'
import { clientFor, test, expect } from './fixtures.ts'

// Photos of a location (docs/materials.md, «Фото локации»): one strip with the photos of the scene on the table,
// «Материалы», the scene editor and history. Every test makes its own e2e-* rows and removes them.

type Client = SupabaseClient<Database>

test.describe.configure({ timeout: 90_000 })

let cleanup: (() => Promise<void>)[] = []

// Every step runs even if an earlier one fails: a scene left active breaks the next runs
test.afterEach(async () => {
  const errors: unknown[] = []
  for (const step of cleanup.reverse()) {
    try {
      await step()
    } catch (error) {
      errors.push(error)
    }
  }
  cleanup = []
  if (errors.length) throw new AggregateError(errors, 'e2e cleanup failed, remove e2e-* rows by hand')
})

async function must<T>(query: PromiseLike<{ data: T; error: unknown }>): Promise<NonNullable<T>> {
  const { data, error } = await query
  if (error) throw error
  if (data === null || data === undefined) throw new Error('Supabase returned no data')
  return data
}

async function run(query: PromiseLike<{ error: unknown }>) {
  const { error } = await query
  if (error) throw error
}

async function drawImage(page: Page, color: string) {
  const bytes = await page.evaluate(async (fill) => {
    const canvas = document.createElement('canvas')
    canvas.width = 900
    canvas.height = 600
    const context = canvas.getContext('2d')!
    context.fillStyle = fill
    context.fillRect(0, 0, 900, 600)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.6))
    return [...new Uint8Array(await blob!.arrayBuffer())]
  }, color)
  return { name: 'e2e.webp', mimeType: 'image/webp', buffer: Buffer.from(bytes) }
}

// A location with ready scenes in it; the rows and files go after the test
async function addLocation(master: Client, sceneCount: number) {
  const prefix = `e2e-${Date.now()}-`
  const id = await must(
    master.rpc('save_location', { p_id: null, p_title: `${prefix}location`, p_description: '', p_notes: '' }),
  )
  cleanup.push(async () => {
    const photos = await must(master.from('location_photos').select('storage_path').eq('location_id', id))
    await run(master.from('locations').delete().eq('id', id))
    if (photos.length) await run(master.storage.from('location-photos').remove(photos.map((row) => row.storage_path)))
  })
  const scenes = await must(
    master
      .from('scenes')
      .insert(
        Array.from({ length: sceneCount }, (_, index) => ({ location_id: id, title: `${prefix}scene-${index + 1}` })),
      )
      .select('id, title')
      .order('title'),
  )
  cleanup.push(async () => {
    for (const scene of scenes) {
      const { data } = await master.from('scenes').select('status').eq('id', scene.id).maybeSingle()
      if (data?.status === 'active') await run(master.rpc('complete_active_scene'))
      if (data) await run(master.rpc('delete_scene', { p_scene_id: scene.id }))
      const files = await must(master.storage.from('scene-photos').list(`scenes/${scene.id}`))
      const paths = files.map((file) => `scenes/${scene.id}/${file.name}`)
      if (paths.length) await run(master.storage.from('scene-photos').remove(paths))
    }
  })
  return { id, title: `${prefix}location`, sceneIds: scenes.map((scene) => scene.id) }
}

async function addPhotos(master: Client, page: Page, locationId: string, count: number) {
  const image = await drawImage(page, 'darkslategray')
  const ids: string[] = []
  for (let index = 0; index < count; index += 1) {
    const id = crypto.randomUUID()
    const path = `locations/${locationId}/${id}.webp`
    await run(
      master.storage.from('location-photos').upload(path, new Uint8Array(image.buffer), { contentType: 'image/webp' }),
    )
    await run(
      master
        .from('location_photos')
        .insert({ id, location_id: locationId, storage_path: path, caption: `Фото ${index + 1}`, sort_order: index }),
    )
    ids.push(id)
  }
  return ids
}

const thumbs = (page: Page) => page.getByTestId('photo-thumb')
const thumb = (page: Page, id: string) => page.locator(`[data-testid="photo-thumb"][data-photo-id="${id}"]`)

test('фото из идущей сцены: выбор до загрузки, показ и перенос в локацию', async ({ asMaster, asPlayer }) => {
  await Promise.all([asMaster.goto('./#/table'), asPlayer.goto('./#/table')])
  const master = await clientFor(asMaster)
  const location = await addLocation(master, 2)
  await run(master.rpc('start_scene', { p_scene_id: location.sceneIds[0] }))
  const images = [await drawImage(asMaster, 'darkslategray'), await drawImage(asMaster, 'midnightblue')]
  const input = asMaster.getByTestId('photo-add-input')

  // Closing the question uploads nothing
  await input.setInputFiles(images[0])
  await asMaster.getByTestId('photo-target-close').click()
  await expect(asMaster.getByTestId('photo-target')).toHaveCount(0)
  await expect(asMaster.getByTestId('photo-add')).toBeEnabled()

  await input.setInputFiles(images[0])
  await asMaster.getByTestId('photo-target-scene').click()
  await asMaster.getByTestId('photo-target-submit').click()
  await expect(thumbs(asMaster)).toHaveCount(1)
  await expect(thumbs(asPlayer)).toHaveCount(1)

  const own = (await thumbs(asPlayer).getAttribute('data-photo-id'))!
  await expect(asPlayer.getByTestId('photo-viewer')).toHaveAttribute('data-photo-id', own)
  await expect(asMaster.getByTestId('photo-show-everyone')).toHaveAttribute('data-shown', 'true')

  // Two files, one question. The first replaces the current showing.
  await input.setInputFiles(images)
  await asMaster.getByTestId('photo-target-location').click()
  await asMaster.getByTestId('photo-target-submit').click()
  await expect(thumbs(asMaster)).toHaveCount(3)
  await expect(asMaster.getByTestId('photo-add')).toBeEnabled()
  expect(await thumbs(asMaster).evaluateAll((items) => items.map((item) => item.dataset.photoSource))).toEqual([
    'scene',
    'location',
    'location',
  ])
  await expect(asMaster.getByTestId('photo-thumb-location')).toHaveCount(2)
  await expect(thumbs(asPlayer)).toHaveCount(3)

  // Showing opens the photo to players, without the mark of the location
  const [shown] = await must(
    master.from('location_photos').select('id').eq('location_id', location.id).order('sort_order'),
  )
  for (const page of [asMaster, asPlayer]) {
    await expect(page.getByTestId('photo-viewer')).toHaveAttribute('data-photo-id', shown.id)
  }
  await expect(asMaster.getByTestId('photo-move-to-location')).toHaveCount(0)
  await expect(thumb(asPlayer, shown.id)).toHaveAttribute('aria-pressed', 'true')
  await expect(thumb(asPlayer, shown.id)).toBeVisible()
  await expect(asPlayer.getByTestId('photo-thumb-location')).toHaveCount(0)
  await expect(thumb(asPlayer, shown.id)).not.toHaveAttribute('data-photo-source')
  await expect(thumb(asMaster, shown.id).getByTestId('photo-thumb-shown')).toBeVisible()

  // Hiding ends the showing
  await asMaster.getByTestId('master-panel-toggle').click()
  await asMaster.locator(`[data-photo-id="${shown.id}"] [data-testid="master-panel-photo-visibility"]`).click()
  await expect(asPlayer.getByTestId('photo-viewer')).toHaveCount(0)
  await expect(thumbs(asPlayer)).toHaveCount(2)

  // The photo of the scene moves to the location while everyone looks at it
  await thumb(asMaster, own).click()
  await asMaster.getByTestId('photo-show-everyone').click()
  await expect(asPlayer.getByTestId('photo-viewer')).toBeVisible()
  const move = asMaster.getByTestId('photo-move-to-location')
  await move.click()
  await expect(move).toHaveAttribute('data-confirm', 'true')
  await move.click()
  await expect(thumb(asMaster, own)).toHaveAttribute('data-photo-source', 'location')
  await expect(move).toHaveCount(0)
  await expect(asMaster.getByTestId('photo-viewer').locator('img')).toBeVisible()
  await expect(asPlayer.getByTestId('photo-viewer').locator('img')).toBeVisible()
  await expect(asMaster.getByTestId('photo-show-everyone')).toHaveAttribute('data-shown', 'true')
  expect(await must(master.storage.from('scene-photos').list(`scenes/${location.sceneIds[0]}`))).toHaveLength(0)

  // The other scene of the location has them all, and players see both open photos
  await run(master.rpc('complete_active_scene'))
  await run(master.rpc('start_scene', { p_scene_id: location.sceneIds[1] }))
  await expect(thumbs(asMaster)).toHaveCount(3)
  await expect(thumbs(asPlayer)).toHaveCount(2)
  await expect(thumb(asPlayer, own)).toBeVisible()
})

test('первое фото, показанное только в ленте, остаётся там до перезагрузки, закрытие переживает уход со стола', async ({
  asMaster,
  asPlayer,
}) => {
  await Promise.all([asMaster.goto('./#/table'), asPlayer.goto('./#/table')])
  const master = await clientFor(asMaster)
  const location = await addLocation(master, 2)
  await run(master.rpc('start_scene', { p_scene_id: location.sceneIds[0] }))
  for (const page of [asMaster, asPlayer]) await expect(page.getByTestId('map-empty')).toBeVisible()
  await asMaster.getByTestId('photo-add-input').setInputFiles(await drawImage(asMaster, 'darkslategray'))
  await asMaster.getByTestId('photo-target-show-feed').click()
  await asMaster.getByTestId('photo-target-location').click()
  await asMaster.getByTestId('photo-target-submit').click()
  await expect(asMaster.getByTestId('photo-add')).toBeEnabled()
  for (const page of [asMaster, asPlayer]) {
    await expect(thumbs(page)).toHaveCount(1)
    await expect(page.getByTestId('map-empty')).toBeVisible()
  }
  await asPlayer.reload()
  const viewer = asPlayer.getByTestId('photo-viewer')
  await expect(viewer).toBeVisible()
  await asPlayer.keyboard.press('Escape')
  await expect(viewer).toHaveCount(0)
  await asPlayer.getByTestId('header-characters-link').click()
  await expect(asPlayer.getByTestId('table-screen')).toHaveCount(0)
  await asPlayer.getByTestId('header-table-link').click()
  await expect(thumbs(asPlayer)).toHaveCount(1)
  await expect(asPlayer.getByTestId('map-empty')).toBeVisible()
  await run(master.rpc('complete_active_scene'))
  await run(master.rpc('start_scene', { p_scene_id: location.sceneIds[1] }))
  await expect(viewer).toBeVisible()
})

test('фото локации в «Материалах»: загрузка, подпись, порядок, доступ и удаление', async ({ asMaster, asPlayer }) => {
  await Promise.all([asMaster.goto('./#/materials'), asPlayer.goto('./#/materials')])
  const master = await clientFor(asMaster)
  const location = await addLocation(master, 0)
  await run(master.from('location_materials').update({ is_open_to_players: true }).eq('location_id', location.id))
  const card = (page: Page) => page.getByTestId('materials-card').filter({ hasText: location.title })
  await card(asPlayer).click()
  await expect(asPlayer.getByTestId('materials-photos-empty')).toBeVisible()

  await card(asMaster).click()
  await asMaster.getByTestId('materials-edit').click()
  const row = asMaster.getByTestId('materials-form-photo')
  await asMaster
    .getByTestId('materials-photo-upload-input')
    .setInputFiles([await drawImage(asMaster, 'darkslategray'), await drawImage(asMaster, 'midnightblue')])
  await expect(row).toHaveCount(2)
  await expect(asMaster.getByTestId('materials-photo-up').nth(1)).toBeEnabled()
  const [first, second] = await row.evaluateAll((items) => items.map((item) => item.dataset.photoId!))

  // The caption is saved when the field is left, here by the press on the button of the order
  await row.nth(1).getByTestId('materials-photo-caption').fill('Вход')
  await row.nth(1).getByTestId('materials-photo-up').click()
  await expect(row.first()).toHaveAttribute('data-photo-id', second)
  await expect(row.first().getByTestId('materials-photo-caption')).toHaveValue('Вход')
  await row.first().getByTestId('materials-photo-access').click()
  await expect(row.first()).toHaveAttribute('data-open', 'true')

  const playerPhotos = asPlayer.getByTestId('materials-photo')
  await expect(playerPhotos).toHaveCount(1)
  await expect(playerPhotos).toHaveAttribute('data-photo-id', second)
  await expect(playerPhotos.locator('img')).toBeVisible()
  await expect(asPlayer.getByTestId('materials-photo-access')).toHaveCount(0)

  await row.nth(1).getByTestId('materials-photo-delete').click()
  await expect(row).toHaveCount(1)
  expect(await must(master.storage.from('location-photos').list(`locations/${location.id}`))).toHaveLength(1)
  expect(await must(master.from('location_photos').select('id').eq('id', first))).toHaveLength(0)

  await asMaster.getByTestId('materials-cancel').click()
  await expect(asMaster.getByTestId('materials-photo')).toHaveCount(1)
  await asMaster.getByTestId('materials-photo-access').click()
  await expect(playerPhotos).toHaveCount(0)
})

test('фото локации в редакторе сцен: перенос, счёт и история', async ({ asMaster }) => {
  await asMaster.goto('./#/scene-editor')
  const master = await clientFor(asMaster)
  const location = await addLocation(master, 1)
  const [sceneId] = location.sceneIds
  const [kept, removed] = await addPhotos(master, asMaster, location.id, 2)
  await asMaster.reload()
  await asMaster.locator(`[data-testid="scene-editor-list-item"][data-entry-id="${sceneId}"]`).click()
  const locationPhotos = asMaster.getByTestId('scene-editor-location-photo')
  await expect(locationPhotos).toHaveCount(2)

  // The same eye as in «Материалах»: for every scene of the location
  const first = asMaster.locator(`[data-testid="scene-editor-location-photo"][data-photo-id="${kept}"]`)
  const isOpen = async () =>
    (await must(master.from('location_photos').select('is_open_to_players').eq('id', kept).single())).is_open_to_players
  const eye = first.getByTestId('scene-editor-location-photo-visibility')
  await expect(first).toHaveAttribute('data-hidden', 'true')
  await eye.click()
  await expect(first).toHaveAttribute('data-hidden', 'false')
  expect(await isOpen()).toBe(true)
  await eye.click()
  await expect(first).toHaveAttribute('data-hidden', 'true')
  expect(await isOpen()).toBe(false)

  // Pressed while the lists are being read again after an autosave: the old answer must not come back to the tile
  let finishRead = () => {}
  const readMayFinish = new Promise<void>((resolve) => (finishRead = resolve))
  let reads = 0
  await asMaster.route('**/rest/v1/location_photos?*', async (route) => {
    const response = await route.fetch()
    reads += 1
    if (reads === 1) await readMayFinish
    await route.fulfill({ response })
  })
  await asMaster.getByTestId('scene-editor-notes-input').fill('Заметка')
  await expect.poll(() => reads).toBe(1)
  await eye.click()
  await expect(first).toHaveAttribute('data-hidden', 'false')
  finishRead()
  await expect(asMaster.getByTestId('scene-editor-save-button')).toHaveAttribute('data-save-state', 'saved')
  await expect(first).toHaveAttribute('data-hidden', 'false')
  expect(await isOpen()).toBe(true)
  await asMaster.unroute('**/rest/v1/location_photos?*')

  await asMaster.getByTestId('scene-editor-photo-upload-input').setInputFiles(await drawImage(asMaster, 'midnightblue'))
  const photo = asMaster.getByTestId('scene-editor-photo')
  await expect(photo).toHaveCount(1)
  const moved = (await photo.getAttribute('data-photo-id'))!
  await expect(photo.getByTestId('scene-editor-photo-move')).toBeEnabled()
  // The answer is lost after the photo has moved: the repeat finds it there and removes the old file
  let calls = 0
  await asMaster.route('**/rpc/move_scene_photo_to_location', async (route) => {
    calls += 1
    if (calls > 1) return route.fallback()
    await route.fetch()
    await route.abort()
  })
  await photo.getByTestId('scene-editor-photo-move').click()
  await expect(photo).toHaveCount(0)
  await expect(locationPhotos).toHaveCount(3)
  expect(calls).toBe(2)
  await expect
    .poll(async () => (await must(master.storage.from('scene-photos').list(`scenes/${sceneId}`))).length)
    .toBe(0)
  // Players have not seen the scene yet, so its photo waits for the master to open it
  const row = await must(master.from('location_photos').select('is_open_to_players').eq('id', moved).single())
  expect(row.is_open_to_players).toBe(false)

  // During the scene photos of the location cannot be deleted, afterwards they leave history as well
  await run(master.rpc('start_scene', { p_scene_id: sceneId }))
  expect((await master.from('location_photos').delete().eq('id', removed)).error).not.toBeNull()
  await run(master.rpc('complete_active_scene'))
  await run(master.from('location_photos').delete().eq('id', removed))
  await asMaster.reload()
  await asMaster.getByTestId('scene-editor-tab-history').click()
  await asMaster.locator(`[data-testid="scene-editor-list-item"][data-entry-id="${sceneId}"]`).click()
  await expect(photo).toHaveCount(2)
  expect(await photo.evaluateAll((items) => items.map((item) => item.dataset.photoId))).toEqual([kept, moved])
  await expect(photo.first()).toHaveAttribute('data-of-location', 'true')
  await expect(photo.first().locator('img')).toBeVisible()
})

for (const source of ['scene', 'location']) {
  test(`фото, добавленное скрытым, игрок не получает: ${source}`, async ({ asMaster, asPlayer }) => {
    await Promise.all([asMaster.goto('./#/table'), asPlayer.goto('./#/table')])
    const master = await clientFor(asMaster)
    const location = await addLocation(master, 1)
    await run(master.rpc('start_scene', { p_scene_id: location.sceneIds[0] }))
    await asMaster.getByTestId('photo-add-input').setInputFiles(await drawImage(asMaster, 'darkslategray'))
    await asMaster.getByTestId(`photo-target-${source}`).click()
    await asMaster.getByTestId('photo-target-show-hidden').click()
    await asMaster.getByTestId('photo-target-submit').click()
    await expect(thumbs(asMaster)).toHaveAttribute('data-hidden', 'true')
    await expect(thumbs(asPlayer)).toHaveCount(0)
    await expect(asPlayer.getByTestId('photo-viewer')).toHaveCount(0)

    await asMaster.getByTestId('photo-thumb-visibility').click()
    await expect(thumbs(asPlayer)).toHaveCount(1)
    await expect(asPlayer.getByTestId('photo-viewer')).toHaveCount(0)
  })
}

test('скрыть фото, пока оно переносится в локацию, нельзя молча', async ({ asMaster }) => {
  await asMaster.goto('./#/table')
  const master = await clientFor(asMaster)
  const location = await addLocation(master, 1)
  await run(master.rpc('start_scene', { p_scene_id: location.sceneIds[0] }))
  await asMaster.getByTestId('photo-add-input').setInputFiles(await drawImage(asMaster, 'darkslategray'))
  await asMaster.getByTestId('photo-target-scene').click()
  await asMaster.getByTestId('photo-target-submit').click()
  await expect(thumbs(asMaster)).toHaveCount(1)
  const id = (await thumbs(asMaster).getAttribute('data-photo-id'))!

  // The base has moved the photo, the answer is still on its way
  let answer = () => {}
  const held = new Promise<void>((resolve) => (answer = resolve))
  let arrived = () => {}
  const moved = new Promise<void>((resolve) => (arrived = resolve))
  await asMaster.route('**/rpc/move_scene_photo_to_location', async (route) => {
    const response = await route.fetch()
    arrived()
    await held
    await route.fulfill({ response })
  })
  // Realtime may tell about the move before the master presses «hide»: the table learns of it only after the press
  await asMaster.route(
    (url) => url.pathname.endsWith('/rest/v1/scenes') && url.search.includes('scene_photos'),
    async (route) => {
      await held
      await route.continue()
    },
  )
  await expect(asMaster.getByTestId('photo-show-everyone')).toHaveAttribute('data-shown', 'true')
  const move = asMaster.getByTestId('photo-move-to-location')
  await move.click()
  await move.click()
  await moved
  const refused = asMaster.waitForResponse(
    (response) => response.request().method() === 'PATCH' && response.url().includes('/scene_photos'),
    { timeout: 5_000 },
  )
  await asMaster.getByTestId('master-panel-toggle').click()
  await asMaster.locator(`[data-photo-id="${id}"] [data-testid="master-panel-photo-visibility"]`).click()
  await refused
  await expect(asMaster.getByTestId('table-error')).toBeVisible()
  answer()
  await expect(thumb(asMaster, id)).toHaveAttribute('data-photo-source', 'location')
  const row = await must(master.from('location_photos').select('is_open_to_players').eq('id', id).single())
  expect(row.is_open_to_players).toBe(true)
})
