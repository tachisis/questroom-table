import type { SupabaseClient } from '@supabase/supabase-js'
import type { Page } from '@playwright/test'
import type { Database } from '../src/lib/supabase/database.types.ts'
import { clientFor, test, expect } from './fixtures.ts'

// Locations are made and removed only in «Материалы»: the way there from a scene and back (docs/scene-editor.md), and
// deleting (docs/materials.md). Every test makes its own e2e-* rows and removes them.

type Client = SupabaseClient<Database>

test.describe.configure({ timeout: 90_000 })

const PICTURE = {
  name: 'map.png',
  mimeType: 'image/png',
  buffer: Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAAEElEQVR4nGP4z8AARwzEcQCukw/x0F8jngAAAABJRU5ErkJggg==',
    'base64',
  ),
}

let cleanup: (() => Promise<unknown>)[] = []
test.afterEach(async () => {
  const steps = cleanup.reverse()
  cleanup = []
  for (const step of steps) await step()
})

async function must<T>(query: PromiseLike<{ data: T; error: unknown }>): Promise<NonNullable<T>> {
  const { data, error } = await query
  if (error) throw error
  if (data === null || data === undefined) throw new Error('Supabase returned no data')
  return data
}

// The client of the open page and the prefix of everything the test makes
async function start(page: Page, path = './#/scene-editor') {
  await page.goto(path)
  const client = await clientFor(page)
  const prefix = `e2e-${Date.now()}-`
  cleanup.push(async () => {
    for (const scene of await must(client.from('scenes').select('id, status').like('title', `${prefix}%`))) {
      if (scene.status === 'active') await client.rpc('complete_active_scene')
      const { error } = await client.rpc('delete_scene', { p_scene_id: scene.id })
      if (error) throw error
    }
    const locations = await must(
      client.from('locations').select('id, location_maps(storage_path)').like('title', `${prefix}%`),
    )
    for (const location of locations) {
      const { error } = await client.from('locations').delete().eq('id', location.id)
      if (error) throw error
      const paths = location.location_maps.map((map) => map.storage_path)
      if (paths.length) await client.storage.from('location-maps').remove(paths)
    }
  })
  return { client, prefix }
}

const addLocation = (client: Client, title: string) =>
  must(client.rpc('save_location', { p_id: null, p_title: title, p_description: '', p_notes: '' }))

async function addScene(client: Client, title: string, locationId: string) {
  const scene = await must(client.from('scenes').insert({ title, location_id: locationId }).select('id').single())
  return scene.id
}

const locationOf = async (client: Client, sceneId: string) =>
  (await must(client.from('scenes').select('location_id').eq('id', sceneId).single())).location_id

const openScene = (page: Page, id: string) =>
  page.locator(`[data-testid="scene-editor-list-item"][data-entry-id="${id}"]`).click()

const openCard = (page: Page, title: string) =>
  page.getByTestId('materials-card').filter({ hasText: title }).first().click()

const locationOption = (page: Page, id: string) =>
  page.locator(`[data-testid="scene-editor-location-option"][data-location-id="${id}"]`)
const chosenLocation = (page: Page) => page.locator('[data-testid="scene-editor-location-option"][aria-checked="true"]')

async function saveNewLocation(page: Page, title: string) {
  await page.getByTestId('materials-title-input').fill(title)
  await page.getByTestId('materials-save').click()
  await expect(page.getByTestId('materials-errand')).toHaveAttribute('data-has-location', 'true')
}

test('новая сцена ждёт, пока мастер создаёт для неё локацию, и получает её', async ({ asMaster: page }) => {
  const { client, prefix } = await start(page)
  await page.getByTestId('scene-editor-create-button').click()
  await page.getByTestId('scene-editor-title-input').fill(`${prefix}scene`)
  await page.getByTestId('scene-editor-line-input').fill('Строка сцены')
  await page.getByTestId('scene-editor-notes-input').fill('Заметка')
  await page.getByTestId('scene-editor-new-location').click()

  await expect(page.getByTestId('materials-title-input')).toBeVisible()
  await expect(page.getByTestId('materials-errand')).toHaveAttribute('data-has-location', 'false')
  await saveNewLocation(page, `${prefix}location`)
  await page.getByTestId('materials-map-upload-input').setInputFiles(PICTURE)
  await expect(page.getByTestId('materials-map-label')).toHaveCount(1)
  // Another tab and another section do not lose the way back
  await page.getByTestId('materials-tab-world').click()
  await page.getByTestId('header-table-link').click()
  await page.getByTestId('header-materials-link').click()
  await page.getByTestId('materials-back-to-scene').click()

  await expect(page.getByTestId('scene-editor-title-input')).toHaveValue(`${prefix}scene`)
  await expect(page.getByTestId('scene-editor-line-input')).toHaveValue('Строка сцены')
  await expect(page.getByTestId('scene-editor-notes-input')).toHaveValue('Заметка')
  const location = await must(client.from('locations').select('id').eq('title', `${prefix}location`).single())
  await expect(chosenLocation(page)).toHaveAttribute('data-location-id', location.id)
  await expect(page.locator('[data-testid="scene-editor-map-option"][aria-checked="true"]')).not.toHaveAttribute(
    'data-map-id',
    '',
  )
  await page.getByTestId('scene-editor-save-button').click()
  await expect(page.getByTestId('scene-editor-save-button')).toHaveAttribute('data-save-state', 'saved')
  const scene = await must(client.from('scenes').select('location_id').eq('title', `${prefix}scene`).single())
  expect(scene.location_id).toBe(location.id)

  // The errand is over
  await page.getByTestId('header-materials-link').click()
  await expect(page.getByTestId('materials-cards')).toBeVisible()
  await expect(page.getByTestId('materials-errand')).toHaveCount(0)
})

test('без новой локации сцена остаётся прежней, а возвращает к ней и «Назад»', async ({ asMaster: page }) => {
  const { client, prefix } = await start(page)
  const locationId = await addLocation(client, `${prefix}location`)
  const id = await addScene(client, `${prefix}scene`, locationId)
  await page.reload()
  await openScene(page, id)
  // Typed just before leaving, with the title erased: the first cannot be saved without the second
  await page.getByTestId('scene-editor-title-input').fill('')
  await page.getByTestId('scene-editor-line-input').fill('Набранная строка')
  await page.getByTestId('scene-editor-new-location').click()
  await expect(page.getByTestId('materials-title-input')).toBeVisible()
  await page.goBack()

  await expect(page.getByTestId('scene-editor-line-input')).toHaveValue('Набранная строка')
  await expect(page.getByTestId('scene-editor-title-input')).toHaveValue('')
  await expect(chosenLocation(page)).toHaveAttribute('data-location-id', locationId)
  await page.getByTestId('scene-editor-title-input').fill(`${prefix}scene 2`)
  await expect(page.getByTestId('scene-editor-save-button')).toHaveAttribute('data-save-state', 'saved')
  expect(await must(client.from('scenes').select('title, scene_line_text').eq('id', id).single())).toEqual({
    title: `${prefix}scene 2`,
    scene_line_text: 'Набранная строка',
  })
})

test('«Карта в локацию» открывает её форму, и новая карта появляется в сцене', async ({ asMaster: page }) => {
  const { client, prefix } = await start(page)
  const locationId = await addLocation(client, `${prefix}location`)
  const id = await addScene(client, `${prefix}scene`, locationId)
  await page.reload()
  await openScene(page, id)
  await page.getByTestId('scene-editor-notes-input').fill('Заметка')
  await page.getByTestId('scene-editor-add-map-button').click()

  await expect(page.getByTestId('materials-title-input')).toHaveValue(`${prefix}location`)
  const notes = await must(client.from('scene_master_notes').select('content').eq('scene_id', id).single())
  expect(notes.content).toBe('Заметка')
  await page.getByTestId('materials-map-upload-input').setInputFiles(PICTURE)
  await expect(page.getByTestId('materials-map-label')).toHaveCount(1)
  await page.getByTestId('materials-back-to-scene').click()
  await expect(page.getByTestId('scene-editor-title-input')).toHaveValue(`${prefix}scene`)
  await expect(page.locator('[data-testid="scene-editor-map-option"]:not([data-map-id=""])')).toHaveCount(1)
})

test('в сцене на столе новую локацию мастер выбирает сам', async ({ asMaster: page }) => {
  const { client, prefix } = await start(page)
  const locationId = await addLocation(client, `${prefix}location`)
  const id = await addScene(client, `${prefix}scene`, locationId)
  await must(client.rpc('start_scene', { p_scene_id: id }))
  await page.reload()
  await openScene(page, id)
  await page.getByTestId('scene-editor-new-location').click()
  await saveNewLocation(page, `${prefix}new`)
  await page.getByTestId('materials-back-to-scene').click()
  await expect(chosenLocation(page)).toHaveAttribute('data-location-id', locationId)
  const added = await must(client.from('locations').select('id').eq('title', `${prefix}new`).single())
  await expect(locationOption(page, added.id)).toHaveAttribute('aria-checked', 'false')
  expect(await locationOf(client, id)).toBe(locationId)
})

test('локацию удаляют в «Материалах», если её не держит сцена, вместе с файлами', async ({ asMaster: page }) => {
  const { client, prefix } = await start(page, './#/materials')
  const locationId = await addLocation(client, `${prefix}location`)
  const otherId = await addLocation(client, `${prefix}other`)
  const path = `locations/${locationId}/${crypto.randomUUID()}.webp`
  await must(client.storage.from('location-maps').upload(path, PICTURE.buffer, { contentType: 'image/webp' }))
  await must(
    client.from('location_maps').insert({ location_id: locationId, label: 'Карта 1', storage_path: path }).select('id'),
  )
  const played = await addScene(client, `${prefix}played`, locationId)
  await must(client.rpc('start_scene', { p_scene_id: played }))
  const ready = await addScene(client, `${prefix}ready`, locationId)
  await page.reload()
  await openCard(page, `${prefix}location`)
  const scenes = page.getByTestId('materials-scenes')
  await expect(scenes).toHaveAttribute('data-count', '2')
  await expect(scenes.locator('[data-status="active"]')).toHaveCount(1)
  await expect(page.getByTestId('materials-delete')).toBeDisabled()

  await must(client.rpc('complete_active_scene'))
  await page.reload()
  await openCard(page, `${prefix}location`)
  await expect(scenes.locator('[data-status="completed"]')).toHaveCount(1)
  // The ready scene still holds it
  await expect(page.getByTestId('materials-delete-note')).toContainText(`${prefix}ready`)
  await expect(page.getByTestId('materials-delete')).toBeDisabled()

  await must(client.from('scenes').update({ location_id: otherId }).eq('id', ready).select('id'))
  await page.reload()
  await openCard(page, `${prefix}location`)
  await expect(scenes).toHaveAttribute('data-count', '1')
  await page.getByTestId('materials-delete').click()
  await page.getByTestId('materials-delete').click()
  await expect(page.getByTestId('materials-view')).toHaveCount(0)
  await expect(page.getByTestId('materials-card').filter({ hasText: `${prefix}location` })).toHaveCount(0)
  expect(await must(client.from('locations').select('id').eq('id', locationId))).toEqual([])
  expect(await must(client.storage.from('location-maps').list(`locations/${locationId}`))).toEqual([])
  expect(await locationOf(client, ready)).toBe(otherId)
})

// Reads of the scenes take a while, so the editor is still loading when the test acts.
async function slowScenes(page: Page) {
  await page.route('**/rest/v1/scenes?*', async (route) => {
    if (route.request().method() === 'GET') await new Promise((resolve) => setTimeout(resolve, 1500))
    await route.continue().catch(() => {})
  })
}

async function leaveDraftForLocation(page: Page, title: string) {
  await page.getByTestId('scene-editor-create-button').click()
  await page.getByTestId('scene-editor-title-input').fill(title)
  await page.getByTestId('scene-editor-notes-input').fill('Заметка')
  await page.getByTestId('scene-editor-new-location').click()
  await expect(page.getByTestId('materials-title-input')).toBeVisible()
}

test('сцена не теряется, если уйти из редактора, пока он загружается', async ({ asMaster: page }) => {
  const { prefix } = await start(page)
  await leaveDraftForLocation(page, `${prefix}scene`)
  await slowScenes(page)
  const read = page.waitForResponse(/\/rest\/v1\/scenes\?/)
  await page.getByTestId('materials-back-to-scene').click()
  await expect(page.getByTestId('scene-editor-screen')).toBeVisible()
  await page.getByTestId('header-table-link').click()
  await expect(page.getByTestId('table-screen')).toBeVisible()
  // The editor that is closed gets its data now
  await read
  await page.unroute('**/rest/v1/scenes?*')
  await page.getByTestId('header-scene-editor-link').click()
  await expect(page.getByTestId('scene-editor-title-input')).toHaveValue(`${prefix}scene`)
  await expect(page.getByTestId('scene-editor-notes-input')).toHaveValue('Заметка')
})

test('сцену, на создание которой не пришёл ответ, возвращение из «Материалов» не создаёт ещё раз', async ({
  asMaster: page,
}) => {
  const { client, prefix } = await start(page)
  const firstId = await addLocation(client, `${prefix}first`)
  await page.reload()
  let creations = 0
  await page.route('**/rest/v1/scenes?*', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback()
    creations += 1
    await route.fetch()
    await route.abort()
  })
  await page.getByTestId('scene-editor-create-button').click()
  await page.getByTestId('scene-editor-title-input').fill(`${prefix}scene`)
  await locationOption(page, firstId).click()
  const save = page.getByTestId('scene-editor-save-button')
  await save.click()
  await expect(save).toHaveAttribute('data-save-state', 'error')
  await page.getByTestId('scene-editor-new-location').click()
  await saveNewLocation(page, `${prefix}location`)
  await page.getByTestId('materials-back-to-scene').click()
  await expect(page.getByTestId('scene-editor-title-input')).toHaveValue(`${prefix}scene`)
  await page.waitForTimeout(1000)
  await expect(save).toHaveAttribute('data-save-state', 'dirty')
  await expect(save).toBeEnabled()
  expect(creations).toBe(1)
})

test('строка и название идущей сцены доходят до игроков, когда мастер вышел из поля', async ({
  asMaster: page,
  asPlayer,
}) => {
  const { client, prefix } = await start(page)
  const id = await addScene(client, `${prefix}scene`, await addLocation(client, `${prefix}location`))
  const { error } = await client.rpc('start_scene', { p_scene_id: id })
  expect(error).toBeNull()
  await page.reload()
  await openScene(page, id)
  await asPlayer.goto('./#/table')
  await expect(asPlayer.getByTestId('scene-title')).toContainText(`${prefix}scene`)
  const read = () => must(client.from('scenes').select('title, scene_line_text').eq('id', id).single())
  const notes = async () =>
    (await client.from('scene_master_notes').select('content').eq('scene_id', id).maybeSingle()).data?.content

  // The notes are still being saved when the master starts on the line
  await page.getByTestId('scene-editor-notes-input').fill('Заметка')
  await page.getByTestId('scene-editor-line-input').focus()
  await page.keyboard.type('Недописанная')
  await expect.poll(notes).toBe('Заметка')
  await page.waitForTimeout(1000)
  expect((await read()).scene_line_text).toBe('')
  await expect(page.getByTestId('scene-editor-save-button')).toHaveAttribute('data-save-state', 'dirty')
  await page.keyboard.type(' фраза')
  await page.getByTestId('scene-editor-title-input').focus()
  await expect(asPlayer.getByTestId('scene-line-text')).toContainText('Недописанная фраза')

  await page.keyboard.press('End')
  await page.keyboard.type(' 2')
  await page.waitForTimeout(1000)
  expect((await read()).title).toBe(`${prefix}scene`)
  await page.getByTestId('scene-editor-notes-input').focus()
  await expect(asPlayer.getByTestId('scene-title')).toContainText(`${prefix}scene 2`)
})

test('вкладка, нажатая во время загрузки, не мешает вернуться к сцене', async ({ asMaster: page }) => {
  const { client, prefix } = await start(page)
  await leaveDraftForLocation(page, `${prefix}scene`)
  await slowScenes(page)
  await page.getByTestId('materials-back-to-scene').click()
  await page.getByTestId('scene-editor-tab-npcs').click()
  await expect(page.getByTestId('scene-editor-title-input')).toHaveValue(`${prefix}scene`)
  await expect(page.getByTestId('scene-editor-tab-scenes')).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByTestId('scene-editor-notes-input')).toHaveValue('Заметка')
  await page.unroute('**/rest/v1/scenes?*')

  // The same for a saved scene with what could not be saved
  const id = await addScene(client, `${prefix}saved`, await addLocation(client, `${prefix}location`))
  await page.getByTestId('scene-editor-discard-button').click()
  await page.getByTestId('leave-dialog-discard').click()
  await page.reload()
  await openScene(page, id)
  await page.getByTestId('scene-editor-title-input').fill('')
  await page.getByTestId('scene-editor-line-input').fill('Набранная строка')
  await page.getByTestId('scene-editor-new-location').click()
  await slowScenes(page)
  await page.getByTestId('materials-back-to-scene').click()
  await page.getByTestId('scene-editor-tab-history').click()
  await expect(page.getByTestId('scene-editor-line-input')).toHaveValue('Набранная строка')
})

test('отказ в удалении обновляет сцены локации, а удалённую локацию сцена больше не ждёт', async ({
  asMaster: page,
}) => {
  const { client, prefix } = await start(page)
  await leaveDraftForLocation(page, `${prefix}scene`)
  await saveNewLocation(page, `${prefix}location`)
  await page.getByTestId('materials-cancel').click()
  const { id } = await must(client.from('locations').select('id').eq('title', `${prefix}location`).single())
  // A scene made on another device takes the location, and this page has not heard of it before the refusal
  let isRefused = false
  await page.route('**/rest/v1/locations?*', async (route) => {
    if (route.request().method() === 'DELETE') isRefused = true
    await route.fallback()
  })
  await page.route('**/rest/v1/scenes?*', (route) =>
    route.request().method() === 'GET' && !isRefused ? route.fulfill({ json: [] }) : route.fallback(),
  )
  const sceneId = await addScene(client, `${prefix}other`, id)
  await page.getByTestId('materials-delete').click()
  await page.getByTestId('materials-delete').click()
  await expect(page.getByTestId('materials-view-message')).toBeVisible()
  await expect(page.getByTestId('materials-delete-note')).toContainText(`${prefix}other`)
  await expect(page.getByTestId('materials-delete')).toBeDisabled()

  const { error } = await client.rpc('delete_scene', { p_scene_id: sceneId })
  expect(error).toBeNull()
  await page.getByTestId('materials-tab-world').click()
  await page.getByTestId('materials-tab-locations').click()
  await openCard(page, `${prefix}location`)
  await page.getByTestId('materials-delete').click()
  await page.getByTestId('materials-delete').click()
  await expect(page.getByTestId('materials-errand')).toHaveAttribute('data-has-location', 'false')
})

test('игрок не видит ни сцен локации, ни удаления', async ({ asMaster, asPlayer }) => {
  const { client, prefix } = await start(asMaster, './#/materials')
  const locationId = await addLocation(client, `${prefix}location`)
  await addScene(client, `${prefix}scene`, locationId)
  await must(
    client
      .from('location_materials')
      .update({ is_open_to_players: true })
      .eq('location_id', locationId)
      .select('location_id'),
  )
  await asPlayer.goto('./#/materials')
  await openCard(asPlayer, `${prefix}location`)
  await expect(asPlayer.getByTestId('materials-view-title')).toBeVisible()
  await expect(asPlayer.getByTestId('materials-scenes')).toHaveCount(0)
  await expect(asPlayer.getByTestId('materials-delete')).toHaveCount(0)
})
