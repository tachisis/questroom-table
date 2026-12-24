import type { Page, Route } from '@playwright/test'
import { test, expect } from './fixtures.ts'
import { mockRealtime } from './realtime-mock.ts'
import { ALL_PLAYER_IDS, PLAYER_ID } from './test-profiles.ts'

// The map when the network is slow and the clicks are quick (docs/map.md)

const SCENE_ID = 'scene-map'
const MAPS = ['map-1', 'map-2']
const NPC_ID = 'npc-1'
const at = new Date().toISOString()
const stats = { sleep: 5, hunger: 5, physical: 5, mental: 5 }
const PICTURE = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800"><rect width="1200" height="800" fill="gray"/></svg>`

interface Token {
  id: string
  scene_id: string
  map_id: string
  profile_id: string | null
  npc_id: string | null
  x: number
  y: number
}

// Answers wait until the test lets them go
function createGate() {
  let open = () => {}
  const opened = new Promise<void>((resolve) => (open = resolve))
  return { open, opened }
}

// A table with one active scene in memory. A call waits for its gate before it changes anything.
async function mockMap(page: Page, { npcCount = 1 } = {}) {
  const npcs = Array.from({ length: npcCount }, (_, index) => ({
    id: `npc-${index + 1}`,
    name: `Имя NPC ${index + 1}`,
    alias: '',
    occupation: '',
    ...stats,
    portrait_path: null,
    revealed: true,
    created_at: at,
    updated_at: at,
  }))
  const state = {
    mapId: MAPS[0],
    openMaps: [...MAPS],
    ambushes: [] as string[],
    tokens: [] as Token[],
    calls: [] as string[],
    places: [] as { x: number; mapId: string }[],
    failAmbush: false,
    gates: {} as Record<string, Promise<void> | undefined>,
  }
  const realtime = await mockRealtime(page)
  const scene = () => ({
    id: SCENE_ID,
    location_id: 'location-1',
    selected_map_id: state.mapId,
    title: 'Сцена 1',
    status: 'active',
    scene_line_text: '',
    shown_photo_id: null,
    shown_photo_at: null,
    created_at: at,
    updated_at: at,
    completed_at: null,
  })
  const reads: Record<string, () => unknown> = {
    table_state: () => ({ active_scene_id: SCENE_ID, active_map_id: state.mapId, scene_line_text: '', updated_at: at }),
    locations: () => [{ id: 'location-1', title: 'Локация 1', created_at: at }],
    location_maps: () =>
      MAPS.map((id, sort_order) => ({
        id,
        location_id: 'location-1',
        label: id,
        storage_path: `${id}.svg`,
        sort_order,
        is_open_to_players: state.openMaps.includes(id),
      })),
    scene_photos: () => [],
    scene_npcs: () => npcs.map(({ id }) => ({ npc_id: id })),
    scene_npc_ambush: () => state.ambushes.map((npc_id) => ({ npc_id })),
    npcs: () => npcs,
    npc_notes: () => [],
    character_notes: () => [],
    scene_master_notes: () => [],
    characters: () =>
      ALL_PLAYER_IDS.map((profile_id) => ({
        profile_id,
        name: `Персонаж ${profile_id}`,
        ...stats,
        alias: '',
        role: '',
        biography: '',
        portrait_path: null,
      })),
  }
  for (const [table, read] of Object.entries(reads))
    await page.route(new RegExp(`/rest/v1/${table}(\\?|$)`), (route) =>
      route.request().method() === 'GET' ? route.fulfill({ json: read() }) : route.abort(),
    )
  await page.route('**/rest/v1/rpc/list_scene_npcs', (route) => route.fulfill({ json: npcs }))
  await page.route(/\/storage\/v1\/object\/.*location-maps/, (route) =>
    route.fulfill({ contentType: 'image/svg+xml', body: PICTURE }),
  )
  const pass = async (name: string) => {
    state.calls.push(name)
    await state.gates[name]
  }
  await page.route(/\/rest\/v1\/scenes(\?|$)/, async (route) => {
    if (route.request().method() === 'GET') {
      const byId = new URL(route.request().url()).searchParams.has('id')
      return route.fulfill({ json: byId ? scene() : [] })
    }
    const { selected_map_id: mapId } = route.request().postDataJSON()
    await pass(`select ${mapId}`)
    state.mapId = mapId
    return route.fulfill({ json: [scene()] })
  })
  await page.route('**/rest/v1/rpc/set_location_map_access', async (route) => {
    const { p_map_id: id, p_is_open: isOpen } = route.request().postDataJSON()
    await pass(`${isOpen ? 'open' : 'hide'} ${id}`)
    state.openMaps = [...state.openMaps.filter((item) => item !== id), ...(isOpen ? [id] : [])]
    return route.fulfill({ status: 204 })
  })
  await page.route(/\/rest\/v1\/map_tokens(\?|$)/, async (route) => {
    const query = new URL(route.request().url()).searchParams
    const matches = (token: Token) =>
      (['map_id', 'profile_id', 'npc_id'] as const).every(
        (column) => !query.has(column) || query.get(column) === `eq.${token[column]}`,
      )
    if (route.request().method() === 'GET') return route.fulfill({ json: state.tokens.filter(matches) })
    await pass('remove')
    state.tokens = state.tokens.filter((token) => !matches(token))
    return route.fulfill({ status: 204 })
  })
  await page.route('**/rest/v1/rpc/place_map_token', async (route) => {
    const {
      p_map_id: map_id,
      p_profile_id: profile_id,
      p_npc_id: npc_id,
      p_x: x,
      p_y: y,
    } = route.request().postDataJSON()
    await pass('place')
    if (map_id !== state.mapId) return refuse(route, 'This map is not on the table')
    const id = `${map_id}:${profile_id ?? npc_id}`
    const token = { id, scene_id: SCENE_ID, map_id, profile_id, npc_id, x, y }
    state.tokens = [...state.tokens.filter((item) => item.id !== id), token]
    state.places.push({ x, mapId: map_id })
    return route.fulfill({ json: token })
  })
  await page.route('**/rest/v1/rpc/set_npc_ambush', async (route) => {
    const { p_npc_id: id, p_ambush: ambush } = route.request().postDataJSON()
    await pass('ambush')
    if (state.failAmbush) return refuse(route, 'The scene is over or does not exist')
    state.ambushes = ambush ? [id] : []
    return route.fulfill({ status: 204 })
  })
  return { state, realtime }
}

const refuse = (route: Route, message: string) =>
  route.fulfill({ status: 400, json: { code: '55000', message, details: null, hint: null } })

const token = (page: Page, owner: string) => page.locator(`[data-testid="map-token"][data-owner="${owner}"]`)
const trayToken = (page: Page, owner: string) => page.locator(`[data-testid="map-tray-token"][data-owner="${owner}"]`)
// An NPC goes from the tray onto the map only by dragging
const dragToMap = (page: Page, owner: string) => trayToken(page, owner).dragTo(page.getByTestId('table-map-surface'))

const PLAYER = `profile:${PLAYER_ID}`
const NPC = `npc:${NPC_ID}`
const npcToken = (x = 0.5, y = 0.5): Token => ({
  id: `${MAPS[0]}:${NPC_ID}`,
  scene_id: SCENE_ID,
  map_id: MAPS[0],
  profile_id: null,
  npc_id: NPC_ID,
  x,
  y,
})

async function openMap(page: Page) {
  await page.goto('./#/table')
  await expect(page.getByTestId('table-map-image')).toBeVisible()
}

async function press(page: Page, owner: string) {
  const box = (await token(page, owner).boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + 16)
  await page.mouse.down()
}

test('The last move is saved after leaving the table at once, the zoom stays', async ({ asPlayer: page }) => {
  const { state } = await mockMap(page)
  await openMap(page)
  await page.getByTestId('map-zoom-in').click()
  await trayToken(page, PLAYER).click()
  await expect.poll(() => state.places.length).toBe(1)

  const gate = createGate()
  state.gates.place = gate.opened
  await token(page, PLAYER).getByRole('button').focus()
  await page.keyboard.press('ArrowRight')
  await expect.poll(() => state.calls.length).toBe(2)
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  const x = (await token(page, PLAYER).getAttribute('data-x'))!

  await page.getByTestId('header-characters-link').click()
  await expect(page.getByTestId('table-screen')).toHaveCount(0)
  await page.getByTestId('header-table-link').click()
  await expect(page.getByTestId('table-map')).toHaveAttribute('data-zoom', '1.40')
  await expect(token(page, PLAYER)).toHaveAttribute('data-x', x)
  gate.open()
  await expect.poll(() => state.tokens[0].x.toFixed(3)).toBe(x)
  await expect(token(page, PLAYER)).toHaveAttribute('data-x', x)
})

test('A press does not put an NPC on the map, dragging and the keyboard do', async ({ asMaster: page }) => {
  const { state } = await mockMap(page)
  await openMap(page)
  await trayToken(page, NPC).click()
  // A player's token still goes there by a press, and shows that the press on the NPC has had its time
  await trayToken(page, PLAYER).click()
  await expect.poll(() => state.places.length).toBe(1)
  await expect(trayToken(page, NPC)).toBeVisible()
  await expect(token(page, NPC)).toHaveCount(0)

  await dragToMap(page, NPC)
  await expect(token(page, NPC)).toBeVisible()
  await expect.poll(() => state.places.length).toBe(2)

  await token(page, NPC).click()
  await page.getByTestId('map-token-remove').click()
  await trayToken(page, NPC).press('Enter')
  await expect(token(page, NPC)).toBeVisible()
})

test('A token removed and placed again at once stays on the map', async ({ asMaster: page }) => {
  const { state } = await mockMap(page)
  state.tokens = [npcToken()]
  await openMap(page)
  const gate = createGate()
  state.gates.remove = gate.opened
  await token(page, NPC).click()
  await page.getByTestId('map-token-remove').click()
  await expect(token(page, NPC)).toHaveCount(0)
  await dragToMap(page, NPC)
  await expect(token(page, NPC)).toBeVisible()
  expect(state.calls).toEqual(['remove'])
  gate.open()
  await expect.poll(() => state.calls).toEqual(['remove', 'place'])
  await expect.poll(() => state.tokens.length).toBe(1)
  await expect(token(page, NPC)).toBeVisible()
})

for (const fails of [false, true])
  test(`An NPC moves only after the ambush is saved, ambush ${fails ? 'fails' : 'works'}`, async ({
    asMaster: page,
  }) => {
    const { state } = await mockMap(page)
    state.tokens = [npcToken()]
    state.failAmbush = fails
    await openMap(page)
    const gate = createGate()
    state.gates.ambush = gate.opened
    await token(page, NPC).click()
    await page.getByTestId('map-token-ambush').click()
    await token(page, NPC).getByRole('button').focus()
    await page.keyboard.press('ArrowRight')
    await expect(token(page, NPC)).not.toHaveAttribute('data-x', '0.500')
    expect(state.calls).toEqual(['ambush'])
    gate.open()
    if (fails) {
      await expect(token(page, NPC)).toHaveAttribute('data-x', '0.500')
      await expect(page.getByTestId('table-error')).toBeVisible()
      expect(state.places).toEqual([])
      // The failure is forgotten by the next move
      await page.keyboard.press('ArrowRight')
    }
    await expect.poll(() => state.places.length).toBe(1)
  })

test('A move waits for the last of many quick ambush changes', async ({ asMaster: page }) => {
  const { state } = await mockMap(page)
  state.tokens = [npcToken()]
  state.ambushes = [NPC_ID]
  await openMap(page)
  const gate = createGate()
  state.gates.ambush = gate.opened
  await token(page, NPC).click()
  const toggle = page.getByTestId('map-token-ambush')
  // Out (on its way), in, a move, out, in
  await toggle.click()
  await toggle.click()
  await token(page, NPC).getByRole('button').focus()
  await page.keyboard.press('ArrowRight')
  await toggle.click()
  await toggle.click()
  expect(state.calls).toEqual(['ambush'])
  gate.open()
  await expect.poll(() => state.calls).toEqual(['ambush', 'ambush', 'place'])
  expect(state.ambushes).toEqual([NPC_ID])
})

test('Tab to a token behind the edge moves the view, and clicks still land where they should', async ({
  asPlayer: page,
}) => {
  const { state } = await mockMap(page)
  state.tokens = [{ ...npcToken(0.95, 0.95), id: 'own', npc_id: null, profile_id: PLAYER_ID }]
  await openMap(page)
  for (let index = 0; index < 5; index += 1) await page.getByTestId('map-zoom-in').click()
  await page.getByTestId('table-map-surface').focus()
  await page.keyboard.press('Tab')
  await expect(token(page, PLAYER).locator(':focus')).toHaveCount(1)
  const surface = page.getByTestId('table-map-surface')
  expect(await surface.evaluate((element) => [element.scrollLeft, element.scrollTop])).toEqual([0, 0])
  const map = (await surface.boundingBox())!
  const box = (await token(page, PLAYER).boundingBox())!
  expect(box.x).toBeGreaterThanOrEqual(map.x)
  expect(box.x + box.width).toBeLessThanOrEqual(map.x + map.width)
  expect(box.y + box.height).toBeLessThanOrEqual(map.y + map.height)

  await page.getByTestId('map-zoom-reset').click()
  const picture = (await page.getByTestId('table-map-image').boundingBox())!
  expect(picture.y + picture.height / 2).toBeCloseTo(map.y + map.height / 2, 0)
})

test('A token placed right after a map switch lands on the new map, the last of quick switches wins', async ({
  asMaster: page,
}) => {
  const { state } = await mockMap(page)
  await openMap(page)
  const gate = createGate()
  state.gates['select map-2'] = gate.opened
  await page.getByTestId('master-panel-toggle').click()
  const tiles = page.getByTestId('master-panel-map')
  await tiles.nth(1).click()
  await tiles.nth(0).click()
  await tiles.nth(1).click()
  await page.getByTestId('master-panel-toggle').click()
  await dragToMap(page, NPC)
  await expect(token(page, NPC)).toBeVisible()
  expect(state.places).toEqual([])
  gate.open()
  await expect.poll(() => state.places.map(({ mapId }) => mapId)).toEqual([MAPS[1]])
  expect(state.mapId).toBe(MAPS[1])
  await expect(page.getByTestId('table-error')).toHaveCount(0)
})

test('A closed map chosen and hidden at once does not open', async ({ asMaster: page }) => {
  const { state } = await mockMap(page)
  state.openMaps = [MAPS[0]]
  await openMap(page)
  const gate = createGate()
  state.gates['select map-2'] = gate.opened
  await page.getByTestId('master-panel-toggle').click()
  await page.getByTestId('master-panel-map').nth(1).click()
  const eye = page.getByTestId('master-panel-map-visibility')
  await expect(eye).toHaveAttribute('aria-pressed', 'true')
  await eye.click()
  gate.open()
  await expect.poll(() => state.calls).toEqual(['select map-2', 'hide map-2'])
  await expect(eye).toHaveAttribute('aria-pressed', 'false')
  expect(state.openMaps).toEqual([MAPS[0]])
})

test('The last press on the eye of the map wins', async ({ asMaster: page }) => {
  const { state } = await mockMap(page)
  state.openMaps = []
  await openMap(page)
  const gate = createGate()
  state.gates['open map-1'] = gate.opened
  await page.getByTestId('master-panel-toggle').click()
  const eye = page.getByTestId('master-panel-map-visibility')
  await eye.click()
  await eye.click()
  await expect(eye).toHaveAttribute('aria-pressed', 'false')
  expect(state.calls).toEqual(['open map-1'])
  gate.open()
  await expect.poll(() => state.calls).toEqual(['open map-1', 'hide map-1'])
  await expect(eye).toHaveAttribute('aria-pressed', 'false')
  expect(state.openMaps).toEqual([])
})

test('The last of quickly chosen closed maps opens, the skipped ones stay closed', async ({ asMaster: page }) => {
  const { state } = await mockMap(page)
  state.openMaps = []
  await openMap(page)
  const gate = createGate()
  state.gates['select map-2'] = gate.opened
  await page.getByTestId('master-panel-toggle').click()
  const tiles = page.getByTestId('master-panel-map')
  for (const index of [1, 0, 1, 0]) await tiles.nth(index).click()
  gate.open()
  await expect.poll(() => state.calls).toEqual(['select map-2', 'select map-1', 'open map-1'])
  await expect(page.getByTestId('master-panel-map-visibility')).toHaveAttribute('aria-pressed', 'true')
  expect(state.openMaps).toEqual([MAPS[0]])
})

test('A map switched or a token removed under the hand cancels the drag', async ({ asPlayer: page }) => {
  const { state, realtime } = await mockMap(page)
  const own = { ...npcToken(), id: 'own', npc_id: null, profile_id: PLAYER_ID }
  state.tokens = [own, { ...own, id: 'own-2', map_id: MAPS[1], x: 0.3 }]
  await openMap(page)
  await press(page, PLAYER)
  await page.mouse.move(500, 300, { steps: 3 })
  state.mapId = MAPS[1]
  await expect(async () => {
    realtime.insert('scenes', { id: SCENE_ID })
    await expect(token(page, PLAYER)).toHaveAttribute('data-x', '0.300', { timeout: 500 })
  }).toPass()
  await page.mouse.move(520, 320, { steps: 3 })
  await page.mouse.up()
  expect(state.calls).toEqual([])

  await press(page, PLAYER)
  await page.mouse.move(500, 300, { steps: 3 })
  state.tokens = []
  realtime.insert('map_tokens', { id: 'own-2' })
  await expect(token(page, PLAYER)).toHaveCount(0)
  await page.mouse.up()
  expect(state.calls).toEqual([])
  // And the next press works
  await trayToken(page, PLAYER).click()
  await expect.poll(() => state.calls).toEqual(['place'])
})

test('Everything on the map stays inside it in the smallest window', async ({ asMaster: page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  const { state } = await mockMap(page, { npcCount: 12 })
  state.tokens = [npcToken()]
  await openMap(page)
  await token(page, NPC).click()
  const map = (await page.getByTestId('table-map').boundingBox())!
  for (const id of ['map-token-actions', 'map-tray', 'map-point-toggle']) {
    const box = (await page.getByTestId(id).boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(map.x)
    expect(box.x + box.width).toBeLessThanOrEqual(map.x + map.width)
    expect(box.y).toBeGreaterThanOrEqual(map.y)
    expect(box.y + box.height).toBeLessThanOrEqual(map.y + map.height)
  }
  // The row of those who are not on the map scrolls, its title stays readable
  const last = page.getByTestId('map-tray-token').last()
  await last.scrollIntoViewIfNeeded()
  const label = (await page.getByTestId('map-tray').locator('p > span').boundingBox())!
  const list = (await page.getByTestId('map-tray').getByTestId('horizontal-scroller').boundingBox())!
  expect(label.x + label.width).toBeLessThanOrEqual(list.x)
  await last.dragTo(page.getByTestId('table-map-surface'))
  await expect(page.getByTestId('map-token')).toHaveCount(2)
})
