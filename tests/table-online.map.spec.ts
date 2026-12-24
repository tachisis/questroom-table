import type { SupabaseClient } from '@supabase/supabase-js'
import type { Locator, Page } from '@playwright/test'
import { clientFor, test, expect } from './fixtures.ts'
import type { Database } from '../src/lib/supabase/database.types.ts'
import { PLAYER_ID } from './test-profiles.ts'

// The map of an active scene (docs/map.md): zoom is private, tokens and «look here» are shared.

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

// A grid instead of a real map, drawn by the browser
async function drawMap(page: Page) {
  const bytes = await page.evaluate(async () => {
    const canvas = document.createElement('canvas')
    canvas.width = 1200
    canvas.height = 800
    const context = canvas.getContext('2d')!
    context.fillStyle = 'darkslategray'
    context.fillRect(0, 0, 1200, 800)
    context.fillStyle = 'slategray'
    for (let x = 0; x < 12; x += 1) for (let y = x % 2; y < 8; y += 2) context.fillRect(x * 100, y * 100, 100, 100)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.6))
    return [...new Uint8Array(await blob!.arrayBuffer())]
  })
  return new Blob([new Uint8Array(bytes)], { type: 'image/webp' })
}

async function startScene(asMaster: Page, asPlayer: Page, { ambush = false } = {}) {
  await Promise.all([asMaster.goto('./#/table'), asPlayer.goto('./#/table')])
  const master = await clientFor(asMaster)
  const player = await clientFor(asPlayer)
  const prefix = `e2e-${Date.now()}-`

  const location = await must(
    master
      .from('locations')
      .insert({ title: `${prefix}location` })
      .select('id')
      .single(),
  )
  cleanup.push(() => master.from('locations').delete().eq('id', location.id))
  const image = await drawMap(asMaster)
  const maps: string[] = []
  for (const label of ['Карта 1', 'Карта 2']) {
    const id = crypto.randomUUID()
    const path = `locations/${location.id}/${id}.webp`
    await run(master.storage.from('location-maps').upload(path, image, { contentType: 'image/webp' }))
    await run(master.from('location_maps').insert({ id, location_id: location.id, label, storage_path: path }))
    cleanup.push(async () => {
      const removed = await master.from('location_maps').delete().eq('id', id)
      await master.storage.from('location-maps').remove([path])
      return removed
    })
    await run(master.rpc('set_location_map_access', { p_map_id: id, p_is_open: true }))
    maps.push(id)
  }
  const npc = await must(
    master
      .from('npcs')
      .insert({ name: `${prefix}npc`, occupation: 'e2e' })
      .select('id')
      .single(),
  )
  cleanup.push(() => master.from('npcs').delete().eq('id', npc.id))
  const scene = await must(
    master
      .from('scenes')
      .insert({ location_id: location.id, selected_map_id: maps[0], title: `${prefix}scene` })
      .select('id')
      .single(),
  )
  cleanup.push(async () => {
    const { data } = await master.from('scenes').select('status').eq('id', scene.id).maybeSingle()
    if (data?.status === 'active') await master.rpc('complete_active_scene')
    return master.rpc('delete_scene', { p_scene_id: scene.id })
  })
  if (ambush) await run(master.rpc('set_npc_ambush', { p_scene_id: scene.id, p_npc_id: npc.id, p_ambush: true }))
  else await run(master.from('scene_npcs').insert({ scene_id: scene.id, npc_id: npc.id }))
  await run(master.rpc('start_scene', { p_scene_id: scene.id }))
  for (const page of [asMaster, asPlayer]) await expect(page.getByTestId('map-zoom-value')).toBeVisible()
  await expect(asPlayer.getByTestId('table-map-image')).toBeVisible()
  await expect(asMaster.getByTestId('table-map-image')).toBeVisible()
  return { master, player, sceneId: scene.id, npcId: npc.id, maps }
}

const token = (page: Page, owner: string) => page.locator(`[data-testid="map-token"][data-owner="${owner}"]`)
const trayToken = (page: Page, owner: string) => page.locator(`[data-testid="map-tray-token"][data-owner="${owner}"]`)
// An NPC goes from the tray onto the map only by dragging
const dragToMap = (page: Page, owner: string) => trayToken(page, owner).dragTo(page.getByTestId('table-map-surface'))

async function center(locator: Locator) {
  const box = (await locator.boundingBox())!
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

async function dragBy(page: Page, locator: Locator, dx: number, dy: number) {
  const { x, y } = await center(locator)
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + dx / 2, y + dy / 2, { steps: 4 })
  await page.mouse.move(x + dx, y + dy, { steps: 4 })
  await page.mouse.up()
}

async function placeOf(client: Client, column: 'profile_id' | 'npc_id', id: string) {
  const { data } = await client.from('map_tokens').select('x, y').eq(column, id).maybeSingle()
  return data
}

test('приближение у каждого своё: колесо, кнопки и клавиши', async ({ asMaster, asPlayer }) => {
  await startScene(asMaster, asPlayer)
  const map = asPlayer.getByTestId('table-map')
  await expect(map).toHaveAttribute('data-zoom', '1.00')
  await expect(asPlayer.getByTestId('map-zoom-out')).toBeDisabled()

  const { x, y } = await center(map)
  await asPlayer.mouse.move(x, y)
  await asPlayer.mouse.wheel(0, -400)
  await expect(map).not.toHaveAttribute('data-zoom', '1.00')
  const image = asPlayer.getByTestId('table-map-image')
  const before = (await image.boundingBox())!
  await asPlayer.mouse.down()
  await asPlayer.mouse.move(x + 60, y + 30, { steps: 4 })
  await asPlayer.mouse.up()
  const after = (await image.boundingBox())!
  expect(after.x - before.x).toBeCloseTo(60, 0)

  await asPlayer.getByTestId('map-zoom-reset').click()
  await expect(map).toHaveAttribute('data-zoom', '1.00')
  await asPlayer.getByTestId('table-map-surface').focus()
  await asPlayer.keyboard.press('+')
  await expect(map).toHaveAttribute('data-zoom', '1.40')
  await expect(asMaster.getByTestId('table-map')).toHaveAttribute('data-zoom', '1.00')
})

test('игрок ставит и двигает свою фишку, мастер видит её сразу', async ({ asMaster, asPlayer }) => {
  const { player } = await startScene(asMaster, asPlayer)
  const owner = `profile:${PLAYER_ID}`
  await expect(asPlayer.getByTestId('map-tray-token')).toHaveCount(1)
  await trayToken(asPlayer, owner).click()
  await expect(token(asPlayer, owner)).toBeVisible()
  await expect(asPlayer.getByTestId('map-tray')).toHaveCount(0)
  await expect(token(asMaster, owner)).toBeVisible()

  await dragBy(asPlayer, token(asPlayer, owner), -120, -60)
  const x = (await token(asPlayer, owner).getAttribute('data-x'))!
  expect(Number(x)).toBeLessThan(0.45)
  await expect(token(asMaster, owner)).toHaveAttribute('data-x', x)
  await expect.poll(async () => (await placeOf(player, 'profile_id', PLAYER_ID))?.x.toFixed(3)).toBe(x)

  await token(asPlayer, owner).getByRole('button').focus()
  await asPlayer.keyboard.press('ArrowRight')
  await expect(token(asPlayer, owner)).not.toHaveAttribute('data-x', x)

  // The master takes it off, and it comes back to the player's tray
  await token(asMaster, owner).click()
  await asMaster.getByTestId('map-token-remove').click()
  await expect(token(asPlayer, owner)).toHaveCount(0)
  await expect(trayToken(asPlayer, owner)).toBeVisible()
})

test('чужую фишку игрок не двигает, места у каждой карты свои', async ({ asMaster, asPlayer }) => {
  const { master, sceneId, npcId, maps } = await startScene(asMaster, asPlayer)
  const owner = `npc:${npcId}`
  const surface = (await asMaster.getByTestId('table-map-surface').boundingBox())!
  const from = await center(trayToken(asMaster, owner))
  await dragBy(asMaster, trayToken(asMaster, owner), surface.x + surface.width / 2 - from.x, -200)
  await expect(token(asPlayer, owner)).toBeVisible()
  const x = (await token(asPlayer, owner).getAttribute('data-x'))!

  await dragBy(asPlayer, token(asPlayer, owner), 100, 0)
  await expect(token(asPlayer, owner)).toHaveAttribute('data-x', x)
  expect((await placeOf(master, 'npc_id', npcId))?.x.toFixed(3)).toBe(x)

  await run(master.from('scenes').update({ selected_map_id: maps[1] }).eq('id', sceneId))
  await expect(token(asPlayer, owner)).toHaveCount(0)
  await expect(trayToken(asMaster, owner)).toBeVisible()
  await run(master.from('scenes').update({ selected_map_id: maps[0] }).eq('id', sceneId))
  await expect(token(asPlayer, owner)).toHaveAttribute('data-x', x)
})

test('NPC в засаде виден только мастеру, пока он его не выведет', async ({ asMaster, asPlayer }) => {
  const { player, npcId } = await startScene(asMaster, asPlayer, { ambush: true })
  const owner = `npc:${npcId}`
  const strip = (page: Page) => page.locator(`[data-testid="npc-strip-item"][data-npc-id="${npcId}"]`)
  await expect(strip(asMaster)).toHaveAttribute('data-ambush', 'true')
  await dragToMap(asMaster, owner)
  await expect(token(asMaster, owner)).toBeVisible()
  await expect.poll(() => placeOf(player, 'npc_id', npcId)).toBeNull()
  await expect(strip(asPlayer)).toHaveCount(0)
  await expect(token(asPlayer, owner)).toHaveCount(0)
  expect(JSON.stringify(await must(player.rpc('list_scene_npcs')))).not.toContain(npcId)

  await token(asMaster, owner).click()
  await asMaster.getByTestId('map-token-ambush').click()
  await expect(strip(asMaster)).toHaveAttribute('data-ambush', 'false')
  await expect(token(asPlayer, owner)).toBeVisible()
  await expect(strip(asPlayer)).toBeVisible()

  // And back, from the same row
  await asMaster.getByTestId('map-token-ambush').click()
  await expect(token(asPlayer, owner)).toHaveCount(0)
  await expect(strip(asPlayer)).toHaveCount(0)
  await expect(token(asMaster, owner)).toBeVisible()
})

test('NPC, поставленный с отметкой «В засаду», у игрока не появляется', async ({ asMaster, asPlayer }) => {
  const { player, npcId } = await startScene(asMaster, asPlayer)
  const owner = `npc:${npcId}`
  const strip = (page: Page) => page.locator(`[data-testid="npc-strip-item"][data-npc-id="${npcId}"]`)
  await expect(strip(asPlayer)).toBeVisible()
  // Every token the player gets, however briefly
  const received: string[] = []
  asPlayer.on('response', async (response) => {
    if (response.url().includes('/rest/v1/map_tokens')) received.push(await response.text().catch(() => ''))
  })

  await asMaster.getByTestId('map-tray-ambush').click()
  await dragToMap(asMaster, owner)
  await expect(token(asMaster, owner)).toBeVisible()
  await expect(strip(asMaster)).toHaveAttribute('data-ambush', 'true')
  await expect(strip(asPlayer)).toHaveCount(0)
  // Nobody is left to hide
  await expect(asMaster.getByTestId('map-tray-ambush')).toHaveCount(0)

  // A player's token ignores the choice and shows that the player's table is up to date
  const playerOwner = `profile:${PLAYER_ID}`
  await trayToken(asMaster, playerOwner).click()
  await expect(token(asPlayer, playerOwner)).toBeVisible()
  await expect(token(asPlayer, owner)).toHaveCount(0)
  expect(await placeOf(player, 'npc_id', npcId)).toBeNull()
  expect(received.join()).not.toContain(npcId)
})

test('не удалось спрятать NPC: отметка «В засаду» остаётся, и следующее нажатие его не показывает', async ({
  asMaster,
  asPlayer,
}) => {
  const { player, npcId } = await startScene(asMaster, asPlayer)
  const owner = `npc:${npcId}`
  await asMaster.route('**/rpc/set_npc_ambush', (route) => route.abort())
  await asMaster.getByTestId('map-tray-ambush').click()
  await dragToMap(asMaster, owner)
  await expect(asMaster.getByTestId('table-error')).toBeVisible()
  await expect(trayToken(asMaster, owner)).toBeVisible()
  await expect(asMaster.getByTestId('map-tray-ambush')).toBeChecked()

  await asMaster.unroute('**/rpc/set_npc_ambush')
  await dragToMap(asMaster, owner)
  const strip = (page: Page) => page.locator(`[data-testid="npc-strip-item"][data-npc-id="${npcId}"]`)
  await expect(strip(asPlayer)).toHaveCount(0)
  await expect(token(asMaster, owner)).toBeVisible()
  await expect(asMaster.getByTestId('map-tray-ambush')).toHaveCount(0)
  expect(await placeOf(player, 'npc_id', npcId)).toBeNull()
})

test('панель мастера, закрытая нажатием вовне, открывается такой же, с незаписанной заметкой', async ({
  asMaster,
  asPlayer,
}) => {
  const { master, sceneId } = await startScene(asMaster, asPlayer)
  const panel = asMaster.getByTestId('master-panel')
  const tab = (name: string) => asMaster.locator(`[data-testid="master-panel-tab"][data-tab="${name}"]`)
  const recipient = asMaster.locator(`[data-testid="master-panel-recipient"][data-profile-id="${PLAYER_ID}"]`)
  const pressOutside = async () => {
    const surface = (await asMaster.getByTestId('table-map-surface').boundingBox())!
    await asMaster.mouse.click(surface.x + 20, surface.y + surface.height / 2)
    await expect(panel).toHaveCount(0)
  }

  await asMaster.getByTestId('master-panel-toggle').click()
  await tab('stats').click()
  await recipient.click()
  await expect(recipient).toHaveAttribute('data-selected', 'false')
  await asMaster.getByTestId('master-panel-stat-reason').fill('Причина 1')
  await pressOutside()
  await asMaster.getByTestId('master-panel-toggle').click()
  await expect(panel).toHaveAttribute('data-tab', 'stats')
  await expect(recipient).toHaveAttribute('data-selected', 'false')
  await expect(asMaster.getByTestId('master-panel-stat-reason')).toHaveValue('Причина 1')

  await tab('notes').click()
  const notes = asMaster.getByTestId('master-panel-scene-notes')
  await expect(notes).not.toHaveAttribute('readonly')
  await asMaster.route('**/scene_master_notes*', (route) =>
    route.request().method() === 'POST' ? route.abort() : route.continue(),
  )
  await notes.fill('Заметка 1')
  await expect(asMaster.getByTestId('table-error')).toBeVisible()
  await pressOutside()
  await asMaster.unroute('**/scene_master_notes*')
  await asMaster.getByTestId('master-panel-toggle').click()
  await expect(notes).toHaveValue('Заметка 1')
  // Opening the panel tries again
  await expect
    .poll(
      async () =>
        (await master.from('scene_master_notes').select('content').eq('scene_id', sceneId).maybeSingle()).data?.content,
    )
    .toBe('Заметка 1')
})

test('незаписанная заметка завершённой сцены не мешает заметкам и завершению следующей', async ({
  asMaster,
  asPlayer,
}) => {
  const { master, sceneId, maps } = await startScene(asMaster, asPlayer)
  const { location_id } = await must(master.from('scenes').select('location_id').eq('id', sceneId).single())
  const next = await must(
    master
      .from('scenes')
      .insert({ location_id, selected_map_id: maps[0], title: `e2e-${Date.now()}-next` })
      .select('id')
      .single(),
  )
  cleanup.push(async () => {
    const { data } = await master.from('scenes').select('status').eq('id', next.id).maybeSingle()
    if (data?.status === 'active') await master.rpc('complete_active_scene')
    return master.rpc('delete_scene', { p_scene_id: next.id })
  })
  const notes = asMaster.getByTestId('master-panel-scene-notes')
  const openNotes = async () => {
    await asMaster.getByTestId('master-panel-toggle').click()
    await asMaster.locator('[data-testid="master-panel-tab"][data-tab="notes"]').click()
    await expect(notes).not.toHaveAttribute('readonly')
  }

  await openNotes()
  await asMaster.route('**/scene_master_notes*', (route) =>
    route.request().method() === 'POST' ? route.abort() : route.continue(),
  )
  await notes.fill('Заметка 1')
  await expect(asMaster.getByTestId('table-error')).toBeVisible()
  // From another device, while the note still waits
  await run(master.rpc('complete_active_scene'))
  await expect(asMaster.getByTestId('table-screen')).toHaveAttribute('data-scene-state', 'waiting')
  await asMaster.unroute('**/scene_master_notes*')
  await run(master.rpc('start_scene', { p_scene_id: next.id }))
  await expect(asMaster.getByTestId('map-zoom-value')).toBeVisible()

  await openNotes()
  await expect(notes).toHaveValue('')
  // «Сохранено» appears without moving the title and the field
  const places = async () => [
    await asMaster.getByTestId('master-panel-notes-title').boundingBox(),
    await notes.boundingBox(),
  ]
  const before = await places()
  await notes.fill('Заметка 2')
  await expect(asMaster.getByTestId('master-panel').getByTestId('saved-mark')).toHaveAttribute('data-visible', 'true')
  expect(await places()).toEqual(before)
  await asMaster.getByTestId('end-scene-button').click()
  await asMaster.getByTestId('end-scene-button').click()
  await expect(asMaster.getByTestId('table-screen')).toHaveAttribute('data-scene-state', 'waiting')
})

test('после скрытой карты мастер выбирает другую, и игрок её видит', async ({ asMaster, asPlayer }) => {
  const { master, sceneId, maps } = await startScene(asMaster, asPlayer)
  await run(master.rpc('set_location_map_access', { p_map_id: maps[0], p_is_open: false }))
  await expect(asPlayer.getByTestId('table-map')).toHaveCount(0)
  // The player reads the same as in a scene without a map: that a map is hidden is the master's secret
  const empty = asPlayer.getByTestId('map-empty')
  await expect(empty).toBeVisible()
  const text = await asPlayer.getByTestId('map-view').innerText()
  await expect(asMaster.getByTestId('map-tag')).toHaveAttribute('data-hidden', 'true')
  await run(master.from('scenes').update({ selected_map_id: null }).eq('id', sceneId))
  await expect(asMaster.getByTestId('map-empty')).toBeVisible()
  await expect(empty).toBeVisible()
  expect(await asPlayer.getByTestId('map-view').innerText()).toBe(text)
  await run(master.rpc('set_location_map_access', { p_map_id: maps[1], p_is_open: false }))
  await run(master.from('scenes').update({ selected_map_id: maps[0] }).eq('id', sceneId))
  await expect(asMaster.getByTestId('map-tag')).toHaveAttribute('data-hidden', 'true')
  await expect(empty).toBeVisible()

  await asMaster.getByTestId('master-panel-toggle').click()
  await asMaster.locator(`[data-testid="master-panel-map"][data-map-id="${maps[1]}"]`).click()
  await expect(empty).toHaveCount(0)
  await expect(asPlayer.getByTestId('table-map-image')).toBeVisible()
  await expect(asPlayer.getByTestId('map-zoom-value')).toBeVisible()
  await expect(asMaster.getByTestId('map-tag')).toHaveAttribute('data-hidden', 'false')

  // A press on the map closes the panel, a press inside it does not
  await expect(asMaster.getByTestId('master-panel')).toBeVisible()
  const surface = (await asMaster.getByTestId('table-map-surface').boundingBox())!
  await asMaster.mouse.click(surface.x + 20, surface.y + surface.height / 2)
  await expect(asMaster.getByTestId('master-panel')).toHaveCount(0)
})

test('указатель мастера сдвигает карту игрока, указатель игрока ждёт у края', async ({ asMaster, asPlayer }) => {
  const { master, maps } = await startScene(asMaster, asPlayer)
  const point = (page: Page, author: string) => page.locator(`[data-testid="map-point"][data-profile-id="${author}"]`)
  const pointAtLeft = async (page: Page) => {
    const image = (await page.getByTestId('table-map-image').boundingBox())!
    await page.getByTestId('map-point-toggle').click()
    await page.mouse.click(image.x + image.width * 0.1, image.y + image.height * 0.3)
  }

  // Zoomed into the right edge: the pointed place is outside
  await asPlayer.getByTestId('table-map-surface').focus()
  for (let index = 0; index < 4; index += 1) await asPlayer.keyboard.press('+')
  for (let index = 0; index < 20; index += 1) await asPlayer.keyboard.press('ArrowRight')
  const image = asPlayer.getByTestId('table-map-image')
  const before = (await image.boundingBox())!

  await pointAtLeft(asMaster)
  await expect(point(asMaster, 'master')).toHaveAttribute('data-visible', 'true')
  await expect(asMaster.getByTestId('table-map')).toHaveAttribute('data-pointing', 'false')
  await expect(point(asPlayer, 'master')).toHaveAttribute('data-visible', 'true')
  expect((await image.boundingBox())!.x).toBeGreaterThan(before.x + 100)
  await expect(point(asPlayer, 'master')).toHaveCount(0)

  // The other way round: the master is zoomed in, and the view stays
  await asMaster.getByTestId('table-map-surface').focus()
  for (let index = 0; index < 4; index += 1) await asMaster.keyboard.press('+')
  for (let index = 0; index < 20; index += 1) await asMaster.keyboard.press('ArrowRight')
  const masterBefore = (await asMaster.getByTestId('table-map-image').boundingBox())!
  await asPlayer.getByTestId('map-zoom-reset').click()
  await pointAtLeft(asPlayer)
  await expect(point(asMaster, PLAYER_ID)).toHaveAttribute('data-visible', 'false')
  expect((await asMaster.getByTestId('table-map-image').boundingBox())!.x).toBeCloseTo(masterBefore.x, 0)

  await run(master.rpc('set_location_map_access', { p_map_id: maps[0], p_is_open: false }))
  await expect(asMaster.getByTestId('map-point-toggle')).toBeDisabled()
  await expect(asPlayer.getByTestId('table-map')).toHaveCount(0)
})

test('место, указанное сразу после смены карты, видно и тому, у кого карта открылась позже', async ({
  asMaster,
  asPlayer,
}) => {
  const { master, sceneId, maps } = await startScene(asMaster, asPlayer)
  // Not the photos: they are read through `scenes` too, after the scene, and would hold the map for longer than
  // a point lives
  await asPlayer.route(/\/rest\/v1\/(scenes|table_state)\?(?!.*scene_photos)/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500))
    await route.continue()
  })
  await run(master.from('scenes').update({ selected_map_id: maps[1] }).eq('id', sceneId))
  await run(master.rpc('point_at_map', { p_map_id: maps[1], p_point_id: crypto.randomUUID(), p_x: 0.5, p_y: 0.5 }))
  await expect(asPlayer.locator('[data-testid="map-point"][data-profile-id="master"]')).toBeVisible()
})
