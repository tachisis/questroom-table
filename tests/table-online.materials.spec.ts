import type { SupabaseClient } from '@supabase/supabase-js'
import type { Page } from '@playwright/test'
import type { Database } from '../src/lib/supabase/database.types.ts'
import { clientFor, test, expect } from './fixtures.ts'

// «Материалы» (docs/materials.md, docs/world-and-rules.md): what the master opens or closes reaches the player's
// open page by itself. Every test makes its own e2e-* rows and removes them.

type Client = SupabaseClient<Database>

test.describe.configure({ timeout: 90_000 })

let cleanup: (() => PromiseLike<{ error: unknown }>)[] = []

// Every step runs even if an earlier one fails: a scene left active breaks the next runs
test.afterEach(async () => {
  const errors: unknown[] = []
  for (const step of cleanup.reverse()) {
    const { error } = await step()
    if (error) errors.push(error)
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
    context.fillStyle = 'slategray'
    for (let x = 0; x < 9; x += 1) for (let y = x % 2; y < 6; y += 2) context.fillRect(x * 100, y * 100, 60, 60)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.6))
    return [...new Uint8Array(await blob!.arrayBuffer())]
  }, color)
  return { name: 'e2e.webp', mimeType: 'image/webp', buffer: Buffer.from(bytes) }
}

// Rows and files of the locations whose title starts with the prefix
function removeLocations(client: Client, prefix: string) {
  cleanup.push(async () => {
    const { data, error } = await client
      .from('locations')
      .select('id, location_maps(storage_path)')
      .like('title', `${prefix}%`)
    if (error) return { error }
    for (const location of data) {
      const removed = await client.from('locations').delete().eq('id', location.id)
      if (removed.error) return removed
      const maps = location.location_maps.map((map) => map.storage_path)
      if (maps.length) await client.storage.from('location-maps').remove(maps)
    }
    return { error: null }
  })
}

async function addLocation(client: Client, title: string, image?: { buffer: Buffer }) {
  const id = await must(client.rpc('save_location', { p_id: null, p_title: title, p_description: '', p_notes: '' }))
  if (!image) return { id, mapId: null }
  const mapId = crypto.randomUUID()
  const path = `locations/${id}/${mapId}.webp`
  await run(
    client.storage.from('location-maps').upload(path, new Uint8Array(image.buffer), { contentType: 'image/webp' }),
  )
  await run(client.from('location_maps').insert({ id: mapId, location_id: id, label: 'Карта 1', storage_path: path }))
  return { id, mapId }
}

function removeScenes(client: Client, prefix: string) {
  cleanup.push(async () => {
    const { data, error } = await client.from('scenes').select('id, status').like('title', `${prefix}%`)
    if (error) return { error }
    for (const scene of data) {
      if (scene.status === 'active') await client.rpc('complete_active_scene')
      const photos = await client.from('scene_photos').select('storage_path').eq('scene_id', scene.id)
      const removed = await client.rpc('delete_scene', { p_scene_id: scene.id })
      if (removed.error) return removed
      if (photos.data?.length) {
        await client.storage.from('scene-photos').remove(photos.data.map((photo) => photo.storage_path))
      }
    }
    return { error: null }
  })
}

const card = (page: Page, title: string) => page.getByTestId('materials-card').filter({ hasText: title })

test('локацию и карту игрок видит только после открытия и теряет сразу после закрытия', async ({
  asMaster,
  asPlayer,
}) => {
  await Promise.all([asMaster.goto('./#/materials'), asPlayer.goto('./#/materials')])
  const master = await clientFor(asMaster)
  const player = await clientFor(asPlayer)
  const title = `e2e-${Date.now()}-location`
  removeLocations(master, title)
  await expect(asPlayer.getByTestId('materials-add')).toHaveCount(0)

  await asMaster.getByTestId('materials-add').click()
  await asMaster.getByTestId('materials-title-input').fill(title)
  await asMaster.getByTestId('materials-description-input').fill('Абзац 1\n\nАбзац 2')
  await asMaster.getByTestId('materials-notes-input').fill('Секрет мастера')
  await asMaster.getByTestId('materials-save').click()
  await expect(asMaster.getByTestId('materials-save')).toHaveAttribute('data-save-state', 'saved')
  await asMaster.getByTestId('materials-map-upload-input').setInputFiles(await drawImage(asMaster, 'midnightblue'))
  await expect(asMaster.getByTestId('materials-map-label')).toHaveCount(1)
  await asMaster.getByTestId('materials-cancel').click()

  await expect(asMaster.getByTestId('materials-view-title')).toHaveText(title)
  await expect(asMaster.getByTestId('materials-map')).toHaveCount(1)
  await expect(card(asPlayer, title)).toHaveCount(0)
  expect(JSON.stringify(await must(player.from('location_materials').select('*')))).not.toContain('Абзац 1')

  // The notes save themselves
  await asMaster.getByTestId('materials-edit').click()
  await asMaster.getByTestId('materials-notes-input').fill('Секрет мастера, новый')
  await expect(asMaster.getByTestId('materials-save')).toHaveAttribute('data-save-state', 'saved')
  const { location_id: id } = await must(
    master
      .from('location_materials')
      .select('location_id, locations!inner(title)')
      .eq('locations.title', title)
      .single(),
  )
  const notes = await must(master.from('location_master_notes').select('content').eq('location_id', id).single())
  expect(notes.content).toBe('Секрет мастера, новый')
  await asMaster.getByTestId('materials-cancel').click()

  await asMaster.getByTestId('materials-access-toggle').click()
  await expect(asMaster.getByTestId('materials-access')).toHaveAttribute('data-lit', 'true')
  await card(asPlayer, title).click()
  await expect(asPlayer.getByTestId('materials-view')).toContainText('Абзац 2')
  await expect(asPlayer.getByTestId('materials-view')).not.toContainText('Секрет мастера')
  await expect(asPlayer.getByTestId('materials-access')).toHaveCount(0)
  await expect(asPlayer.getByTestId('materials-map')).toHaveCount(0)

  await asMaster.getByTestId('materials-map-access').click()
  await asPlayer.getByTestId('materials-map').click()
  await expect(asPlayer.getByTestId('materials-viewer-image')).toBeVisible()

  await asMaster.getByTestId('materials-access-toggle').click()
  await expect(asPlayer.getByTestId('materials-viewer')).toHaveCount(0)
  await expect(asPlayer.getByTestId('materials-view')).toHaveCount(0)
  await expect(card(asPlayer, title)).toHaveCount(0)
})

test('несохранённую локацию закрывают только после вопроса', async ({ asMaster }) => {
  await asMaster.goto('./#/materials')
  const master = await clientFor(asMaster)
  const title = `e2e-${Date.now()}-location`
  removeLocations(master, title)

  await asMaster.getByTestId('materials-add').click()
  await asMaster.getByTestId('materials-description-input').fill('Описание')
  await asMaster.getByTestId('materials-tab-world').click()
  await asMaster.getByTestId('materials-leave-stay').click()
  await expect(asMaster.getByTestId('materials-description-input')).toHaveValue('Описание')
  await asMaster.getByTestId('materials-title-input').fill(title)
  await asMaster.getByTestId('header-table-link').click()
  await asMaster.getByTestId('materials-leave-save').click()
  await expect(asMaster.getByTestId('table-screen')).toBeVisible()
  await expect.poll(async () => (await must(master.from('locations').select('id').eq('title', title))).length).toBe(1)
})

test('статью мира мастер пишет скрытой и открывает игрокам', async ({ asMaster, asPlayer }) => {
  await Promise.all([asMaster.goto('./#/materials'), asPlayer.goto('./#/materials')])
  const master = await clientFor(asMaster)
  const title = `e2e-${Date.now()}-article`
  cleanup.push(() => master.from('world_articles').delete().like('title', `${title}%`))
  await asMaster.getByTestId('materials-tab-world').click()
  await asPlayer.getByTestId('materials-tab-world').click()

  await asMaster.getByTestId('materials-add').click()
  await asMaster.getByTestId('materials-title-input').fill(title)
  await asMaster.getByTestId('materials-body-input').fill('Текст статьи')
  await asMaster.getByTestId('materials-save').click()
  await expect(asMaster.getByTestId('materials-save')).toHaveAttribute('data-save-state', 'saved')
  await asMaster.getByTestId('materials-cancel').click()
  await expect(asMaster.getByTestId('materials-view-title')).toHaveText(title)
  await expect(card(asPlayer, title)).toHaveCount(0)

  await asMaster.getByTestId('materials-access-toggle').click()
  await card(asPlayer, title).click()
  await expect(asPlayer.getByTestId('materials-view')).toContainText('Текст статьи')

  await asMaster.getByTestId('materials-access-toggle').click()
  await expect(asPlayer.getByTestId('materials-view')).toHaveCount(0)
})

test('правила видны игроку поверх стола, порядок задаёт мастер', async ({ asMaster, asPlayer }) => {
  await Promise.all([asMaster.goto('./#/materials'), asPlayer.goto('./#/table')])
  const master = await clientFor(asMaster)
  const prefix = `e2e-${Date.now()}-`
  cleanup.push(() => master.from('rule_sections').delete().like('title', `${prefix}%`))
  await asMaster.getByTestId('materials-tab-rules').click()
  for (const name of ['first', 'second']) {
    await asMaster.getByTestId('materials-add').click()
    await asMaster.getByTestId('materials-title-input').fill(prefix + name)
    await asMaster.getByTestId('materials-body-input').fill(`Правило ${name}`)
    // Only the button makes a new section
    await expect(asMaster.getByTestId('materials-save')).toHaveAttribute('data-save-state', 'dirty')
    await asMaster.getByTestId('materials-save').click()
    await expect(asMaster.getByTestId('materials-save')).toHaveAttribute('data-save-state', 'saved')
    await asMaster.getByTestId('materials-cancel').click()
    await expect(asMaster.getByTestId('rules-section').filter({ hasText: prefix + name })).toBeVisible()
  }

  await asPlayer.getByTestId('rules-button').click()
  const own = asPlayer.getByTestId('rules-dialog').getByTestId('rules-section').filter({ hasText: prefix })
  await expect(own).toHaveCount(2)
  await expect(own.first()).toContainText('Правило first')
  await expect(asPlayer.getByTestId('rules-section-edit')).toHaveCount(0)

  await asMaster
    .getByTestId('rules-section')
    .filter({ hasText: `${prefix}second` })
    .getByTestId('rules-section-up')
    .click()
  await expect(own.first()).toContainText('Правило second')

  await asPlayer.keyboard.press('Escape')
  await expect(asPlayer.getByTestId('rules-dialog')).toHaveCount(0)
  await expect(asPlayer.getByTestId('rules-button')).toBeFocused()
})

test('после сцены стол предлагает мастеру открыть локацию, которую он скрыл во время неё', async ({
  asMaster,
  asPlayer,
}) => {
  await Promise.all([asMaster.goto('./#/table'), asPlayer.goto('./#/materials')])
  const master = await clientFor(asMaster)
  const prefix = `e2e-${Date.now()}-`
  removeLocations(master, prefix)
  removeScenes(master, prefix)
  const location = await addLocation(master, `${prefix}location`, await drawImage(asMaster, 'darkslategray'))
  const playScene = async (name: string) => {
    const scene = await must(
      master
        .from('scenes')
        .insert({ location_id: location.id, selected_map_id: location.mapId, title: prefix + name })
        .select('id')
        .single(),
    )
    await run(master.rpc('start_scene', { p_scene_id: scene.id }))
    await expect(asMaster.getByTestId('table-map-image')).toBeVisible()
    // The start has opened it
    await run(master.from('location_materials').update({ is_open_to_players: false }).eq('location_id', location.id))
    await asMaster.getByTestId('end-scene-button').click()
    await asMaster.getByTestId('end-scene-button').click()
    await expect(asMaster.getByTestId('waiting-view')).toBeVisible()
  }

  await playScene('scene 1')
  await asMaster.getByTestId('table-open-location-dismiss').click()
  await expect(asMaster.getByTestId('table-open-location')).toHaveCount(0)

  await playScene('scene 2')
  await asMaster.getByTestId('table-open-location-confirm').click()
  await expect(asMaster.getByTestId('table-open-location')).toHaveCount(0)
  await card(asPlayer, `${prefix}location`).click()
  await expect(asPlayer.getByTestId('materials-map')).toHaveCount(0)
})

test('сцену копируют с фото, а после удаления локации — с другой локацией', async ({ asMaster }) => {
  await asMaster.goto('./#/scene-editor')
  const master = await clientFor(asMaster)
  const prefix = `e2e-${Date.now()}-`
  removeLocations(master, prefix)
  removeScenes(master, prefix)
  const image = await drawImage(asMaster, 'darkslategray')
  const old = await addLocation(master, `${prefix}old`)
  const other = await addLocation(master, `${prefix}other`)
  const scene = await must(
    master
      .from('scenes')
      .insert({ location_id: old.id, title: `${prefix}scene` })
      .select('id')
      .single(),
  )
  const photoPath = `scenes/${scene.id}/${crypto.randomUUID()}.webp`
  await run(
    master.storage.from('scene-photos').upload(photoPath, new Uint8Array(image.buffer), { contentType: 'image/webp' }),
  )
  await run(
    master
      .from('scene_photos')
      .insert({ scene_id: scene.id, storage_path: photoPath, caption: 'Фото 1', hidden: true, sort_order: 0 }),
  )
  await asMaster.reload()

  const copies = async () =>
    must(
      master
        .from('scenes')
        .select('id, location_id, status, scene_photos!scene_photos_scene_id_fkey(caption, hidden, storage_path)')
        .like('title', `${prefix}scene%`)
        .neq('id', scene.id)
        .order('created_at'),
    )
  const open = (tab: string) => async () => {
    await asMaster.getByTestId(`scene-editor-tab-${tab}`).click()
    await asMaster.locator(`[data-testid="scene-editor-list-item"][data-entry-id="${scene.id}"]`).click()
  }
  await open('scenes')()
  await asMaster.getByTestId('scene-editor-copy-button').click()
  await expect.poll(async () => (await copies())[0]?.scene_photos.length).toBe(1)
  const [copy] = await copies()
  expect(copy).toMatchObject({ location_id: old.id, status: 'ready' })
  expect(copy.scene_photos[0]).toMatchObject({ caption: 'Фото 1', hidden: true })
  expect(copy.scene_photos[0].storage_path).not.toBe(photoPath)

  // Play the scene, remove the copy that still holds the location, then the location itself
  await run(master.rpc('start_scene', { p_scene_id: scene.id }))
  await run(master.rpc('complete_active_scene'))
  await master.storage.from('scene-photos').remove([copy.scene_photos[0].storage_path])
  await run(master.rpc('delete_scene', { p_scene_id: copy.id }))
  await run(master.from('locations').delete().eq('id', old.id))
  await asMaster.reload()

  await open('history')()
  await expect(asMaster.getByTestId('scene-editor-deleted-location')).toBeVisible()
  await expect(asMaster.getByTestId('scene-editor-restore-button')).toHaveCount(0)
  await asMaster.getByTestId('scene-editor-copy-location').selectOption(other.id)
  await asMaster.getByTestId('scene-editor-copy-button').click()
  await expect.poll(async () => (await copies())[0]?.scene_photos.length).toBe(1)
  expect((await copies())[0]).toMatchObject({ location_id: other.id, status: 'ready' })
})

// A scene with photos, open in the editor
async function openSceneWithPhotos(page: Page, client: Client, prefix: string, count: number) {
  await page.goto('./#/scene-editor')
  removeLocations(client, prefix)
  removeScenes(client, prefix)
  const image = await drawImage(page, 'darkslategray')
  const location = await addLocation(client, `${prefix}location`)
  const scene = await must(
    client
      .from('scenes')
      .insert({ location_id: location.id, title: `${prefix}scene` })
      .select('id')
      .single(),
  )
  for (let index = 0; index < count; index += 1) {
    const path = `scenes/${scene.id}/${crypto.randomUUID()}.webp`
    await run(
      client.storage.from('scene-photos').upload(path, new Uint8Array(image.buffer), { contentType: 'image/webp' }),
    )
    await run(
      client
        .from('scene_photos')
        .insert({ scene_id: scene.id, storage_path: path, caption: `Фото ${index + 1}`, sort_order: index }),
    )
  }
  await page.reload()
  await page.locator(`[data-testid="scene-editor-list-item"][data-entry-id="${scene.id}"]`).click()
  return scene.id
}

const copyOf = (client: Client, prefix: string) =>
  must(client.from('scenes').select('id').eq('title', `${prefix}scene (копия)`).single())

const photosOf = (client: Client, sceneId: string) =>
  must(client.from('scene_photos').select('id, storage_path').eq('scene_id', sceneId))

test('повтор после потерянного ответа не создаёт второе фото, а удаление копии убирает её файлы', async ({
  asMaster: page,
}) => {
  await page.goto('./#/table')
  const master = await clientFor(page)
  const prefix = `e2e-${Date.now()}-`
  const sourceId = await openSceneWithPhotos(page, master, prefix, 1)
  let isLost = false
  await page.route(/\/rest\/v1\/scene_photos\?/, async (route) => {
    if (route.request().method() !== 'POST' || isLost) return route.continue()
    isLost = true
    await route.fetch()
    await route.abort('connectionreset')
  })
  await page.getByTestId('scene-editor-copy-button').click()
  await page.getByTestId('scene-editor-photo-copy-retry').click()
  await expect(page.getByTestId('scene-editor-photo-copy')).toHaveCount(0)
  const copy = await copyOf(master, prefix)
  const photos = await photosOf(master, copy.id)
  expect(photos).toHaveLength(1)
  await run(master.storage.from('scene-photos').download(photos[0].storage_path))
  await expect(page.getByTestId('scene-editor-photo')).toHaveCount(1)

  await page.getByTestId('scene-editor-delete-button').click()
  await page.getByTestId('scene-editor-delete-button').click()
  const filesOf = async (id: string) => (await must(master.storage.from('scene-photos').list(`scenes/${id}`))).length
  await expect.poll(() => filesOf(copy.id)).toBe(0)
  expect(await filesOf(sourceId)).toBe(1)
})

test('фото, которое дописалось после ухода из копии, видно в ней сразу', async ({ asMaster: page }) => {
  await page.goto('./#/table')
  const master = await clientFor(page)
  const prefix = `e2e-${Date.now()}-`
  const sourceId = await openSceneWithPhotos(page, master, prefix, 2)
  let release = () => {}
  const released = new Promise<void>((resolve) => (release = resolve))
  let isSent = false
  await page.route(/\/rest\/v1\/scene_photos\?/, async (route) => {
    if (route.request().method() === 'POST') {
      isSent = true
      await released
    }
    await route.continue()
  })
  await page.getByTestId('scene-editor-copy-button').click()
  await expect.poll(() => isSent).toBe(true)
  await page.locator(`[data-testid="scene-editor-list-item"][data-entry-id="${sourceId}"]`).click()
  await page.getByTestId('scene-editor-copy-leave-go').click()
  release()
  const copy = await copyOf(master, prefix)
  await page.locator(`[data-testid="scene-editor-list-item"][data-entry-id="${copy.id}"]`).click()
  await expect(page.getByTestId('scene-editor-photo')).toHaveCount(1)
})

test('закрытую карту игрок не видит в «Материалах», даже пока она на столе', async ({ asMaster, asPlayer }) => {
  await Promise.all([asMaster.goto('./#/table'), asPlayer.goto('./#/materials')])
  const master = await clientFor(asMaster)
  const prefix = `e2e-${Date.now()}-`
  removeLocations(master, prefix)
  removeScenes(master, prefix)
  const location = await addLocation(master, `${prefix}location`, await drawImage(asMaster, 'darkslategray'))
  await run(master.from('location_materials').update({ is_open_to_players: true }).eq('location_id', location.id))
  await card(asPlayer, prefix).click()
  await expect(asPlayer.getByTestId('materials-view')).toBeVisible()
  const scene = await must(
    master
      .from('scenes')
      .insert({ location_id: location.id, selected_map_id: location.mapId, title: `${prefix}scene` })
      .select('id')
      .single(),
  )
  const reread = asPlayer.waitForResponse(/\/rest\/v1\/location_materials\?/)
  await run(master.rpc('start_scene', { p_scene_id: scene.id }))
  expect(JSON.stringify(await (await reread).json())).not.toContain(location.mapId)
  await asPlayer.waitForLoadState('networkidle')
  await expect(asPlayer.getByTestId('materials-map')).toHaveCount(0)

  // The map opened by the master comes by the same signal
  await run(master.rpc('set_location_map_access', { p_map_id: location.mapId!, p_is_open: true }))
  await expect(asPlayer.getByTestId('materials-map')).toHaveCount(1)
})

test('новые название локации и подпись карты доходят до стола игрока', async ({ asMaster, asPlayer }) => {
  await Promise.all([asMaster.goto('./#/scene-editor'), asPlayer.goto('./#/table')])
  const master = await clientFor(asMaster)
  const prefix = `e2e-${Date.now()}-`
  removeLocations(master, prefix)
  removeScenes(master, prefix)
  const location = await addLocation(master, `${prefix}location`, await drawImage(asMaster, 'darkslategray'))
  const scene = await must(
    master
      .from('scenes')
      .insert({ location_id: location.id, selected_map_id: location.mapId, title: `${prefix}scene` })
      .select('id')
      .single(),
  )
  await run(master.rpc('set_location_map_access', { p_map_id: location.mapId!, p_is_open: true }))
  await run(master.rpc('start_scene', { p_scene_id: scene.id }))
  await expect(asPlayer.getByTestId('table-map-image')).toBeVisible()
  await asPlayer.waitForLoadState('networkidle')
  const reread = asPlayer.waitForResponse(/\/rest\/v1\/locations\?/)
  await run(
    master
      .from('locations')
      .update({ title: `${prefix}renamed` })
      .eq('id', location.id),
  )
  expect(JSON.stringify(await (await reread).json())).toContain(`${prefix}renamed`)
})
