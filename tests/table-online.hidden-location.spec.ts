import type { SupabaseClient } from '@supabase/supabase-js'
import type { Page } from '@playwright/test'
import type { Database } from '../src/lib/supabase/database.types.ts'
import { clientFor, test, expect } from './fixtures.ts'

// A scene whose location or map players do not see yet, and the one access of a map in every section
// (docs/materials.md). Every test makes its own e2e-* rows and removes them.

type Client = SupabaseClient<Database>

test.describe.configure({ timeout: 90_000 })

const PICTURE = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAAEElEQVR4nGP4z8AARwzEcQCukw/x0F8jngAAAABJRU5ErkJggg==',
  'base64',
)

let cleanup: (() => Promise<unknown>) | undefined
test.afterEach(async () => {
  await cleanup?.()
  cleanup = undefined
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

// A ready scene in a hidden location with one closed map
async function addScene(client: Client) {
  const title = `e2e-${Date.now()}`
  const locationId = await must(
    client.rpc('save_location', { p_id: null, p_title: title, p_description: '', p_notes: '' }),
  )
  const path = `locations/${locationId}/${crypto.randomUUID()}.png`
  let sceneId: string | undefined
  cleanup = async () => {
    if (sceneId) {
      const scene = await must(client.from('scenes').select('status').eq('id', sceneId).single())
      if (scene.status === 'active') await run(client.rpc('complete_active_scene'))
      await run(client.rpc('delete_scene', { p_scene_id: sceneId }))
    }
    await run(client.from('locations').delete().eq('id', locationId))
    await run(client.storage.from('location-maps').remove([path]))
  }
  await run(client.storage.from('location-maps').upload(path, PICTURE, { contentType: 'image/png' }))
  const map = await must(
    client
      .from('location_maps')
      .insert({ location_id: locationId, label: 'Карта 1', storage_path: path })
      .select('id')
      .single(),
  )
  const scene = await must(
    client.from('scenes').insert({ title, location_id: locationId, selected_map_id: map.id }).select('id').single(),
  )
  sceneId = scene.id
  return { title, locationId, mapId: map.id, sceneId }
}

const access = async (client: Client, { locationId, mapId }: { locationId: string; mapId: string }) => ({
  location: (
    await must(client.from('location_materials').select('is_open_to_players').eq('location_id', locationId).single())
  ).is_open_to_players,
  map: (await must(client.from('location_maps').select('is_open_to_players').eq('id', mapId).single()))
    .is_open_to_players,
})

const pickOnTable = async (page: Page, sceneId: string) => {
  await page.locator(`[data-testid="ready-scene"][data-scene-id="${sceneId}"]`).click()
  await page.getByTestId('start-scene-button').click()
}

const statusOf = async (client: Client, sceneId: string) =>
  (await must(client.from('scenes').select('status').eq('id', sceneId).single())).status

test('запуск со стола предупреждает, что локация откроется, и открывает карту по просьбе', async ({
  asMaster,
  asPlayer,
}) => {
  await Promise.all([asMaster.goto('./#/table'), asPlayer.goto('./#/materials')])
  const client = await clientFor(asMaster)
  const scene = await addScene(client)
  await asMaster.reload()

  await pickOnTable(asMaster, scene.sceneId)
  await expect(asMaster.getByTestId('scene-start-location')).toBeVisible()
  await asMaster.getByTestId('scene-start-cancel').click()
  await expect(asMaster.getByTestId('scene-start')).toHaveCount(0)
  expect(await statusOf(client, scene.sceneId)).toBe('ready')
  expect(await access(client, scene)).toEqual({ location: false, map: false })

  await asMaster.getByTestId('start-scene-button').click()
  await asMaster.getByTestId('scene-start-confirm').click()
  await expect(asMaster.getByTestId('table-map-image')).toBeVisible()
  await expect(asMaster.getByTestId('scene-start')).toHaveCount(0)
  await expect.poll(() => access(client, scene)).toEqual({ location: true, map: true })
  await asPlayer.getByTestId('materials-card').filter({ hasText: scene.title }).click()
  await expect(asPlayer.getByTestId('materials-map')).toHaveCount(1)
})

test('запуск и восстановление из редактора сцен открывают локацию, а карта остаётся скрытой', async ({ asMaster }) => {
  await asMaster.goto('./#/scene-editor')
  const client = await clientFor(asMaster)
  const scene = await addScene(client)
  await asMaster.reload()
  const entry = asMaster.locator(`[data-testid="scene-editor-list-item"][data-entry-id="${scene.sceneId}"]`)
  await entry.click()

  await asMaster.getByTestId('scene-editor-start-button').click()
  await asMaster.getByTestId('scene-start-map').click()
  await asMaster.getByTestId('scene-start-confirm').click()
  await expect(asMaster.getByTestId('scene-start')).toHaveCount(0)
  expect(await statusOf(client, scene.sceneId)).toBe('active')
  expect(await access(client, scene)).toEqual({ location: true, map: false })

  await run(client.rpc('complete_active_scene'))
  await run(client.from('location_materials').update({ is_open_to_players: false }).eq('location_id', scene.locationId))
  await asMaster.reload()
  await asMaster.getByTestId('scene-editor-tab-history').click()
  await entry.click()
  await asMaster.getByTestId('scene-editor-restore-button').click()
  await expect(asMaster.getByTestId('scene-start-location')).toBeVisible()
  await asMaster.getByTestId('scene-start-map').click()
  await asMaster.getByTestId('scene-start-confirm').click()
  await expect.poll(() => statusOf(client, scene.sceneId)).toBe('active')
  expect(await access(client, scene)).toEqual({ location: true, map: false })
})

test('без скрытого сцена запускается сразу, со скрытой картой — с вопросом', async ({ asMaster }) => {
  await asMaster.goto('./#/table')
  const client = await clientFor(asMaster)
  const scene = await addScene(client)
  await run(client.from('location_materials').update({ is_open_to_players: true }).eq('location_id', scene.locationId))
  await asMaster.reload()

  await pickOnTable(asMaster, scene.sceneId)
  await expect(asMaster.getByTestId('scene-start-map')).toBeVisible()
  await expect(asMaster.getByTestId('scene-start-location')).toHaveCount(0)
  await asMaster.getByTestId('scene-start-close').click()

  await run(client.rpc('set_location_map_access', { p_map_id: scene.mapId, p_is_open: true }))
  await asMaster.getByTestId('start-scene-button').click()
  await expect(asMaster.getByTestId('table-map-image')).toBeVisible()
  await expect(asMaster.getByTestId('scene-start')).toHaveCount(0)
})

test('глаз карты один: стол, «Материалы» и редактор сцен', async ({ asMaster, asPlayer }) => {
  await Promise.all([asMaster.goto('./#/table'), asPlayer.goto('./#/table')])
  const client = await clientFor(asMaster)
  const scene = await addScene(client)
  await asMaster.reload()
  const playerMap = asPlayer.getByTestId('table-map-image')
  const noMap = asPlayer.getByTestId('map-empty')

  await pickOnTable(asMaster, scene.sceneId)
  await asMaster.getByTestId('scene-start-map').click()
  await asMaster.getByTestId('scene-start-confirm').click()
  await expect(noMap).toBeVisible()
  await expect(asMaster.getByTestId('map-tag')).toHaveAttribute('data-hidden', 'true')

  await asMaster.getByTestId('header-materials-link').click()
  await asMaster.getByTestId('materials-card').filter({ hasText: scene.title }).click()
  const inMaterials = asMaster.getByTestId('materials-map')
  await expect(inMaterials).toHaveAttribute('data-open', 'false')
  await asMaster.getByTestId('materials-map-access').click()
  await expect(inMaterials).toHaveAttribute('data-open', 'true')
  await expect(playerMap).toBeVisible()

  await asMaster.getByTestId('header-table-link').click()
  await asMaster.getByTestId('master-panel-toggle').click()
  const onTable = asMaster.getByTestId('master-panel-map-visibility')
  await expect(onTable).toHaveAttribute('aria-pressed', 'true')
  await onTable.click()
  await expect(noMap).toBeVisible()
  expect((await access(client, scene)).map).toBe(false)

  await asMaster.goto('./#/scene-editor')
  await asMaster.locator(`[data-testid="scene-editor-list-item"][data-entry-id="${scene.sceneId}"]`).click()
  const inEditor = asMaster.getByTestId('scene-editor-map-visibility')
  await expect(inEditor).toHaveAttribute('aria-pressed', 'false')
  await inEditor.click()
  await expect(playerMap).toBeVisible()
  expect((await access(client, scene)).map).toBe(true)
})

test('карта, открытая в окне запуска из редактора, показана открытой и там', async ({ asMaster }) => {
  await asMaster.goto('./#/scene-editor')
  const client = await clientFor(asMaster)
  const scene = await addScene(client)
  await asMaster.reload()
  await asMaster.locator(`[data-testid="scene-editor-list-item"][data-entry-id="${scene.sceneId}"]`).click()
  // Slower than the re-read of the lists after the start
  await asMaster.route('**/rpc/set_location_map_access', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500))
    await route.continue()
  })
  await asMaster.getByTestId('scene-editor-start-button').click()
  await asMaster.getByTestId('scene-start-confirm').click()
  await expect(asMaster.getByTestId('scene-start')).toHaveCount(0)
  await expect(asMaster.getByTestId('scene-editor-map-visibility')).toHaveAttribute('aria-pressed', 'true')
  expect((await access(client, scene)).map).toBe(true)
})

test('редактор: карта идущей сцены, которая не открылась, открывается повтором', async ({ asMaster }) => {
  await asMaster.goto('./#/scene-editor')
  const client = await clientFor(asMaster)
  const scene = await addScene(client)
  await run(client.from('scenes').update({ selected_map_id: null }).eq('id', scene.sceneId))
  await run(client.rpc('start_scene', { p_scene_id: scene.sceneId }))
  await asMaster.reload()
  await asMaster.locator(`[data-testid="scene-editor-list-item"][data-entry-id="${scene.sceneId}"]`).click()
  let calls = 0
  await asMaster.route('**/rpc/set_location_map_access', (route) =>
    (calls += 1) === 1 ? route.abort() : route.continue(),
  )
  await asMaster.locator('[data-testid="scene-editor-map-option"]').last().click()
  const save = asMaster.getByTestId('scene-editor-save-button')
  await expect(save).toHaveAttribute('data-save-state', 'error')
  expect((await access(client, scene)).map).toBe(false)
  await save.click()
  await expect(save).toHaveAttribute('data-save-state', 'saved')
  await expect(asMaster.getByTestId('scene-editor-map-visibility')).toHaveAttribute('aria-pressed', 'true')
  expect((await access(client, scene)).map).toBe(true)
})
