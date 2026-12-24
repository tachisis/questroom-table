import type { SupabaseClient } from '@supabase/supabase-js'
import type { Page } from '@playwright/test'
import type { Database } from '../src/lib/supabase/database.types.ts'
import { clientFor, test, expect } from './fixtures.ts'

// The map editor (docs/map-editor.md) with a real database: what is drawn becomes a picture for the players and can be
// opened again. Every test makes its own e2e-* location and removes it.

type Client = SupabaseClient<Database>
test.describe.configure({ timeout: 90_000 })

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

async function addLocation(client: Client, name: string) {
  const title = `e2e-${Date.now()}-${name}`
  const id = await must(client.rpc('save_location', { p_id: null, p_title: title, p_description: '', p_notes: '' }))
  cleanup.push(async () => {
    const files = await client.storage.from('location-maps').list(`locations/${id}`)
    const { error } = await client.from('locations').delete().eq('id', id)
    if (error) throw error
    const paths = (files.data ?? []).map((file) => `locations/${id}/${file.name}`)
    if (paths.length) await client.storage.from('location-maps').remove(paths)
  })
  return { id, title }
}

const listMaps = (client: Client, locationId: string) =>
  must(client.from('location_maps').select('*').eq('location_id', locationId).order('sort_order'))

async function openForm(page: Page, title: string) {
  await page.getByTestId('materials-card').filter({ hasText: title }).click()
  await page.getByTestId('materials-edit').click()
}

// Coordinates of the map, 1600 × 1000
async function onScreen(page: Page, x: number, y: number) {
  const box = (await page.getByTestId('map-editor-canvas').boundingBox())!
  return { x: box.x + (x / 1600) * box.width, y: box.y + (y / 1000) * box.height }
}

async function drag(page: Page, from: [number, number], to: [number, number]) {
  const start = await onScreen(page, ...from)
  const end = await onScreen(page, ...to)
  await page.mouse.move(start.x, start.y)
  await page.mouse.down()
  await page.mouse.move((start.x + end.x) / 2, (start.y + end.y) / 2)
  await page.mouse.move(end.x, end.y)
  await page.mouse.up()
}

async function press(page: Page, x: number, y: number) {
  const point = await onScreen(page, x, y)
  await page.mouse.click(point.x, point.y)
}

const GROUPS: Record<string, string> = {
  room: 'architecture',
  wall: 'architecture',
  door: 'architecture',
  stairs: 'architecture',
  sofa: 'furniture',
  tree: 'environment',
  road: 'environment',
  area: 'environment',
  box: 'figures',
}

async function chooseTool(page: Page, name: string) {
  const group = page.getByTestId(`map-editor-group-${GROUPS[name]}`)
  if (GROUPS[name] && (await group.getAttribute('aria-expanded')) === 'false') await group.click()
  await page.getByTestId(`map-editor-tool-${name}`).click()
}
const elements = (page: Page, type?: string) =>
  page.locator(`[data-testid="map-editor-element"]${type ? `[data-element-type="${type}"]` : ''}`)

// Colour of the picture in the given place of the map
function colorAt(page: Page, bytes: Uint8Array, x: number, y: number) {
  return page.evaluate(
    async ({ data, left, top }) => {
      const bitmap = await createImageBitmap(new Blob([new Uint8Array(data)]))
      const canvas = document.createElement('canvas')
      canvas.width = bitmap.width
      canvas.height = bitmap.height
      const context = canvas.getContext('2d')!
      context.drawImage(bitmap, 0, 0)
      const [r, g, b] = context.getImageData((left * bitmap.width) / 1600, (top * bitmap.height) / 1000, 1, 1).data
      return { width: bitmap.width, height: bitmap.height, r, g, b }
    },
    { data: [...bytes], left: x, top: y },
  )
}

test('мастер рисует карту всеми элементами, она становится картинкой и открывается снова', async ({
  asMaster,
  asPlayer,
}) => {
  await Promise.all([asMaster.goto('./#/materials'), asPlayer.goto('./#/materials')])
  const master = await clientFor(asMaster)
  const player = await clientFor(asPlayer)
  const { id, title } = await addLocation(master, 'draw')
  await openForm(asMaster, title)
  await asMaster.getByTestId('materials-map-draw-new').click()
  await expect(asMaster.getByTestId('map-editor')).toHaveAttribute('data-status', 'ready')
  await expect(asMaster.getByTestId('map-editor-name')).toHaveValue('Карта 1')

  // An empty map is not saved
  await asMaster.getByTestId('map-editor-save').click()
  await expect(asMaster.getByTestId('map-editor-error')).toBeVisible()

  await chooseTool(asMaster, 'area')
  await drag(asMaster, [1000, 100], [1500, 500])
  await asMaster.locator('[data-testid="map-editor-surface"][data-value="water"]').click()
  await chooseTool(asMaster, 'road')
  await drag(asMaster, [100, 900], [1500, 900])
  await chooseTool(asMaster, 'room')
  await drag(asMaster, [200, 200], [600, 600])
  await chooseTool(asMaster, 'wall')
  await drag(asMaster, [400, 200], [400, 400])
  await chooseTool(asMaster, 'box')
  await drag(asMaster, [450, 250], [550, 350])
  await chooseTool(asMaster, 'door')
  await press(asMaster, 900, 700)
  await expect(asMaster.getByTestId('map-editor-hint')).toHaveAttribute('data-notice', 'true')
  await expect(elements(asMaster, 'door')).toHaveCount(0)
  await press(asMaster, 405, 595)
  await expect(elements(asMaster, 'door')).toHaveCount(1)
  await chooseTool(asMaster, 'label')
  await press(asMaster, 300, 500)
  await expect(asMaster.getByTestId('map-editor-text')).toBeFocused()
  await asMaster.keyboard.type('Зал')
  await expect(elements(asMaster)).toHaveCount(7)
  await asMaster.getByTestId('map-editor-name').fill('Первый этаж')
  await asMaster.getByTestId('map-editor-save').click()
  await expect(asMaster.getByTestId('map-editor')).toHaveCount(0)
  await expect(asMaster.getByTestId('materials-map-label')).toHaveValue('Первый этаж')

  const [map] = await listMaps(master, id)
  expect(map).toMatchObject({ label: 'Первый этаж', is_drawn: true, is_open_to_players: false })
  const file = await must(master.storage.from('location-maps').download(map.storage_path))
  expect(file.size).toBeLessThanOrEqual(71_680)
  const bytes = new Uint8Array(await file.arrayBuffer())
  // Water, the floor and the door: the colours of the page got into the file. The door is brown.
  const water = await colorAt(asMaster, bytes, 1250, 300)
  expect(water).toMatchObject({ width: 1600, height: 1000 })
  expect(water.b).toBeGreaterThan(water.r + 40)
  const door = await colorAt(asMaster, bytes, 400, 600)
  expect(door.r).toBeGreaterThan(door.b + 60)
  const wall = await colorAt(asMaster, bytes, 200, 300)
  expect(Math.min(wall.r, wall.g, wall.b)).toBeGreaterThan(180)

  // The player gets the picture of an open map and never its elements
  await must(master.from('location_materials').update({ is_open_to_players: true }).eq('location_id', id).select())
  const opened = await master.rpc('set_location_map_access', { p_map_id: map.id, p_is_open: true })
  expect(opened.error).toBeNull()
  expect(await listMaps(player, id)).toHaveLength(1)
  expect((await player.from('location_map_drawings').select('*').eq('map_id', map.id)).data).toEqual([])

  // Again in the editor: the room goes away together with its door
  await asMaster.getByTestId('materials-map-draw').click()
  await expect(elements(asMaster)).toHaveCount(7)
  await press(asMaster, 250, 550)
  await expect(asMaster.getByTestId('map-editor-panel')).toHaveAttribute('data-element-type', 'room')
  await asMaster.keyboard.press('Delete')
  await expect(elements(asMaster)).toHaveCount(5)
  await asMaster.keyboard.press('Control+z')
  await expect(elements(asMaster)).toHaveCount(7)
  await asMaster.keyboard.press('Control+Shift+z')
  await expect(elements(asMaster)).toHaveCount(5)
  await asMaster.getByTestId('map-editor-save').click()
  await expect(asMaster.getByTestId('map-editor')).toHaveCount(0)
  const [changed] = await listMaps(master, id)
  expect(changed).toMatchObject({ id: map.id, is_open_to_players: true })
  expect(changed.storage_path).not.toBe(map.storage_path)
  // Only the new picture is left
  const files = await must(master.storage.from('location-maps').list(`locations/${id}`))
  expect(files.map((item) => `locations/${id}/${item.name}`)).toEqual([changed.storage_path])
})

test('фигуры двигаются, растут и гнутся, дверь идёт за стеной, перетаскивание — один шаг отмены', async ({
  asMaster,
}) => {
  await asMaster.goto('./#/materials')
  const { title } = await addLocation(await clientFor(asMaster), 'edit')
  await openForm(asMaster, title)
  await asMaster.getByTestId('materials-map-draw-new').click()
  await chooseTool(asMaster, 'room')
  await drag(asMaster, [200, 200], [500, 500])
  // The next room starts in the corner of the previous one and does not pull it
  await drag(asMaster, [500, 500], [700, 700])
  await expect(elements(asMaster, 'room')).toHaveCount(2)
  await asMaster.keyboard.press('Control+z')
  await chooseTool(asMaster, 'door')
  await press(asMaster, 350, 200)
  const door = elements(asMaster, 'door').locator('> g')
  await expect(door).toHaveAttribute('transform', 'translate(350 200) rotate(0)')

  await asMaster.keyboard.press('Escape')
  await drag(asMaster, [300, 400], [500, 500])
  await expect(door).toHaveAttribute('transform', 'translate(550 300) rotate(0)')
  await asMaster.keyboard.press('Control+z')
  await expect(door).toHaveAttribute('transform', 'translate(350 200) rotate(0)')
  await asMaster.keyboard.press('Control+y')

  // The right lower corner: 6 × 6 cells become 10 × 8
  await drag(asMaster, [700, 600], [900, 700])
  await expect(asMaster.getByTestId('map-editor-width')).toHaveValue('10')
  await expect(asMaster.getByTestId('map-editor-height')).toHaveValue('8')
  await asMaster.getByTestId('map-editor-width').fill('4')
  await asMaster.keyboard.press('Enter')
  await expect(door).toHaveAttribute('transform', 'translate(500 300) rotate(0)')

  await chooseTool(asMaster, 'wall')
  await drag(asMaster, [1000, 200], [1400, 200])
  await asMaster.keyboard.press('Escape')
  const wall = elements(asMaster, 'wall').locator('path').last()
  // The small point in the middle bends the wall, brought to the end it goes away
  await drag(asMaster, [1200, 200], [1200, 400])
  await expect(wall).toHaveAttribute('d', 'M1000 200L1200 400L1400 200')
  await drag(asMaster, [1200, 400], [1400, 200])
  await expect(wall).toHaveAttribute('d', 'M1000 200L1400 200')

  // Without the mouse: Enter puts the element in the middle, arrows move it
  await chooseTool(asMaster, 'box')
  await asMaster.keyboard.press('Enter')
  const object = elements(asMaster, 'object').locator('> g')
  await expect(object).toHaveAttribute('transform', 'translate(800 500) rotate(0)')
  await asMaster.keyboard.press('ArrowRight')
  await asMaster.keyboard.press('ArrowRight')
  await expect(object).toHaveAttribute('transform', 'translate(850 500) rotate(0)')
  await asMaster.keyboard.press('Control+z')
  await expect(object).toHaveAttribute('transform', 'translate(800 500) rotate(0)')
})

test('несохранённую карту не потерять: спрашивает «Закрыть» и «Назад» в браузере', async ({ asMaster }) => {
  await asMaster.goto('./#/table')
  const { id, title } = await addLocation(await clientFor(asMaster), 'leave')
  await asMaster.getByTestId('header-materials-link').click()
  await openForm(asMaster, title)
  // Unsaved text of the form under the editor waits there
  await asMaster.getByTestId('materials-description-input').fill('Описание')
  await asMaster.getByTestId('materials-map-draw-new').click()
  await chooseTool(asMaster, 'room')
  await press(asMaster, 500, 500)

  await asMaster.getByTestId('map-editor-close').click()
  await asMaster.getByTestId('materials-leave-stay').click()
  await expect(elements(asMaster)).toHaveCount(1)
  await asMaster.goBack()
  await expect(asMaster.getByTestId('materials-leave-dialog')).toBeVisible()
  await asMaster.keyboard.press('Escape')
  await expect(asMaster.getByTestId('materials-leave-dialog')).toHaveCount(0)
  await expect(asMaster).toHaveURL(/#\/materials$/)

  // Esc: first the tool, then the choice, then the window
  await asMaster.keyboard.press('Escape')
  await asMaster.keyboard.press('Escape')
  await asMaster.keyboard.press('Escape')
  await asMaster.getByTestId('materials-leave-save').click()
  await expect(asMaster.getByTestId('map-editor')).toHaveCount(0)
  await expect(asMaster.getByTestId('materials-description-input')).toHaveValue('Описание')
  expect(await listMaps(await clientFor(asMaster), id)).toHaveLength(1)
})

test('число и текст из поля достаются своему элементу, пустая подпись не остаётся на карте', async ({ asMaster }) => {
  const failures: Error[] = []
  asMaster.on('pageerror', (failure) => failures.push(failure))
  await asMaster.goto('./#/materials')
  const { title } = await addLocation(await clientFor(asMaster), 'fields')
  await openForm(asMaster, title)
  await asMaster.getByTestId('materials-map-draw-new').click()
  await chooseTool(asMaster, 'room')
  await drag(asMaster, [100, 100], [300, 300])
  await drag(asMaster, [800, 100], [1100, 400])
  await chooseTool(asMaster, 'select')
  const width = asMaster.getByTestId('map-editor-width')

  // Straight from the field to another room
  await press(asMaster, 200, 200)
  await width.fill('8')
  await press(asMaster, 950, 250)
  await expect(width).toHaveValue('6')
  await press(asMaster, 200, 200)
  await expect(width).toHaveValue('8')
  // Esc in the field
  await width.fill('5')
  await asMaster.keyboard.press('Escape')
  await expect(asMaster.getByTestId('map-editor-panel')).toHaveCount(0)
  await press(asMaster, 200, 200)
  await expect(width).toHaveValue('5')

  await chooseTool(asMaster, 'label')
  await press(asMaster, 600, 700)
  await asMaster.getByTestId('map-editor-text').fill('')
  await press(asMaster, 1300, 800)
  await expect(elements(asMaster, 'label')).toHaveCount(0)
  await asMaster.keyboard.press('Control+z')
  await expect(elements(asMaster, 'label')).toHaveCount(1)
  // Esc in the empty field is one step: the window does not ask to be closed
  await press(asMaster, 600, 700)
  await asMaster.getByTestId('map-editor-text').fill('')
  await asMaster.keyboard.press('Escape')
  await expect(elements(asMaster, 'label')).toHaveCount(0)
  await expect(asMaster.getByTestId('materials-leave-dialog')).toHaveCount(0)
  expect(failures).toEqual([])
})

test('дверь меняет ширину, подпись переносится на новую строку, у мебели есть своя подпись', async ({ asMaster }) => {
  await asMaster.goto('./#/materials')
  const client = await clientFor(asMaster)
  const { id, title } = await addLocation(client, 'texts')
  await openForm(asMaster, title)
  await asMaster.getByTestId('materials-map-draw-new').click()
  // One group is open at a time
  await expect(asMaster.getByTestId('map-editor-tool-room')).toBeVisible()
  await asMaster.getByTestId('map-editor-group-furniture').click()
  await expect(asMaster.getByTestId('map-editor-tool-sofa')).toBeVisible()
  await expect(asMaster.getByTestId('map-editor-tool-room')).toBeHidden()

  await chooseTool(asMaster, 'room')
  await drag(asMaster, [200, 200], [800, 600])
  await chooseTool(asMaster, 'door')
  await press(asMaster, 500, 200)
  const select = asMaster.getByTestId('map-editor-tool-select')
  await expect(select).toHaveAttribute('aria-pressed', 'false')
  // The round button lies on the map and does not draw through itself
  await select.click()
  await expect(select).toHaveAttribute('aria-pressed', 'true')
  await expect(elements(asMaster)).toHaveCount(2)
  const width = asMaster.getByTestId('map-editor-width')
  await expect(width).toHaveValue('1,5')
  const end = (await asMaster.locator('[data-handle="end"][data-x="1"]').boundingBox())!
  const [middle, target] = [{ x: end.x + end.width / 2, y: end.y + end.height / 2 }, await onScreen(asMaster, 600, 200)]
  const from = await onScreen(asMaster, 537.5, 200)
  await asMaster.mouse.move(middle.x, middle.y)
  await asMaster.mouse.down()
  await asMaster.mouse.move(middle.x + target.x - from.x, target.y, { steps: 3 })
  await asMaster.mouse.up()
  await expect(width).toHaveValue('3')
  await width.fill('4')
  await asMaster.keyboard.press('Enter')
  await expect(width).toHaveValue('4')

  await chooseTool(asMaster, 'sofa')
  await press(asMaster, 400, 450)
  const caption = asMaster.getByTestId('map-editor-caption')
  await expect(caption).toHaveValue('Диван')
  await caption.fill('Старый диван')

  await chooseTool(asMaster, 'label')
  await press(asMaster, 1200, 500)
  const text = asMaster.getByTestId('map-editor-text')
  await expect(text).toBeFocused()
  await asMaster.keyboard.type('Длинный')
  await asMaster.keyboard.press('Enter')
  await asMaster.keyboard.type('коридор')
  await expect(elements(asMaster, 'label').locator('tspan')).toHaveCount(2)
  await asMaster.locator('[data-testid="map-editor-label-size"][data-value="small"]').click()
  await expect(elements(asMaster, 'label').locator('text')).toHaveCSS('font-size', '20px')
  // Delete in the field changes the text and not the map
  await text.press('Delete')
  await expect(elements(asMaster)).toHaveCount(4)
  await asMaster.getByTestId('map-editor-save').click()
  await expect(asMaster.getByTestId('map-editor')).toHaveCount(0)

  const [map] = await listMaps(client, id)
  const drawing = await must(client.from('location_map_drawings').select('elements').eq('map_id', map.id).single())
  expect(drawing.elements).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ type: 'door', width: 200 }),
      expect.objectContaining({ type: 'object', shape: 'sofa', text: 'Старый диван' }),
      expect.objectContaining({ type: 'label', size: 'small', text: 'Длинный\nкоридор' }),
    ]),
  )
  // The picture has the door as wide as in the editor: 4 cells around x = 550
  const file = await must(client.storage.from('location-maps').download(map.storage_path))
  const door = await colorAt(asMaster, new Uint8Array(await file.arrayBuffer()), 470, 200)
  expect(door.r).toBeGreaterThan(door.b + 60)
})

test('карандаш сразу после правки подписи открывает карту с новой подписью', async ({ asMaster }) => {
  await asMaster.goto('./#/materials')
  const client = await clientFor(asMaster)
  const { id, title } = await addLocation(client, 'label')
  await openForm(asMaster, title)
  await asMaster.getByTestId('materials-map-draw-new').click()
  await chooseTool(asMaster, 'room')
  await press(asMaster, 500, 500)
  await asMaster.getByTestId('map-editor-save').click()
  await expect(asMaster.getByTestId('map-editor')).toHaveCount(0)

  // The label reaches the server later than the pencil is pressed
  await asMaster.route('**/rest/v1/location_maps?*', async (route) => {
    if (route.request().method() === 'PATCH') await new Promise((resolve) => setTimeout(resolve, 700))
    await route.fallback()
  })
  await asMaster.getByTestId('materials-map-label').fill('Подвал')
  await asMaster.getByTestId('materials-map-draw').click()
  await expect(asMaster.getByTestId('map-editor-name')).toHaveValue('Подвал')
  await asMaster.getByTestId('map-editor-close').click()

  await asMaster.goto('./#/scene-editor')
  await asMaster.getByTestId('scene-editor-tab-locations').click()
  await asMaster.getByTestId('scene-editor-list-item').filter({ hasText: title }).click()
  // The preview redraws the list of maps when it arrives
  await expect(asMaster.getByTestId('scene-editor-map').locator('img')).toBeVisible()
  await asMaster.getByTestId('scene-editor-map-label').fill('Крыша')
  await asMaster.getByTestId('scene-editor-map-draw').click()
  await expect(asMaster.getByTestId('map-editor-name')).toHaveValue('Крыша')
  await expect(asMaster.getByTestId('map-editor')).toHaveAttribute('data-status', 'ready')
  await asMaster.getByTestId('map-editor-save').click()
  await expect(asMaster.getByTestId('map-editor')).toHaveCount(0)
  expect((await listMaps(client, id)).map((map) => map.label)).toEqual(['Крыша'])
})

test('два сохранения в одном окне оставляют в хранилище один файл', async ({ asMaster }) => {
  await asMaster.goto('./#/table')
  const client = await clientFor(asMaster)
  const { id, title } = await addLocation(client, 'files')
  await asMaster.getByTestId('header-materials-link').click()
  await openForm(asMaster, title)
  await asMaster.getByTestId('materials-description-input').fill('Описание')
  await asMaster.getByTestId('materials-map-draw-new').click()
  await chooseTool(asMaster, 'room')
  await press(asMaster, 500, 500)
  // «Назад»: the map is saved, the question about the form keeps the window open
  await asMaster.goBack()
  await asMaster.getByTestId('materials-leave-save').click()
  await expect.poll(async () => (await listMaps(client, id)).length).toBe(1)
  await asMaster.getByTestId('materials-leave-stay').click()
  await chooseTool(asMaster, 'room')
  await press(asMaster, 1000, 500)
  await asMaster.getByTestId('map-editor-save').click()
  await expect(asMaster.getByTestId('map-editor')).toHaveCount(0)
  const [map] = await listMaps(client, id)
  const files = await must(client.storage.from('location-maps').list(`locations/${id}`))
  expect(files.map((file) => `locations/${id}/${file.name}`)).toEqual([map.storage_path])
})

test('в редакторе сцен карту рисуют там же, а во время сцены в локации рисунок закрыт', async ({ asMaster }) => {
  await asMaster.goto('./#/materials')
  const client = await clientFor(asMaster)
  const { id, title } = await addLocation(client, 'scene')
  await asMaster.goto('./#/scene-editor')
  await asMaster.getByTestId('scene-editor-tab-locations').click()
  await asMaster.getByTestId('scene-editor-list-item').filter({ hasText: title }).click()
  await asMaster.getByTestId('scene-editor-map-draw-new').click()
  await chooseTool(asMaster, 'area')
  await press(asMaster, 500, 500)
  await asMaster.getByTestId('map-editor-save').click()
  await expect(asMaster.getByTestId('scene-editor-map').locator('img')).toBeVisible()
  await expect(asMaster.getByTestId('scene-editor-map-draw')).toBeEnabled()

  const [map] = await listMaps(client, id)
  const sceneTitle = `${title}-scene`
  const scene = await must(
    client.from('scenes').insert({ title: sceneTitle, location_id: id, selected_map_id: map.id }).select('id').single(),
  )
  cleanup.push(async () => {
    await client.rpc('complete_active_scene')
    const { error } = await client.rpc('delete_scene', { p_scene_id: scene.id })
    if (error) throw error
  })
  expect((await client.rpc('start_scene', { p_scene_id: scene.id })).error).toBeNull()
  await expect(asMaster.getByTestId('scene-editor-map-draw')).toBeDisabled()
  const refused = await client.rpc('save_drawn_map', {
    p_map_id: map.id,
    p_location_id: id,
    p_label: 'Другая',
    p_storage_path: `locations/${id}/other.webp`,
    p_elements: [],
  })
  expect(refused.error?.message).toBe('MAP_LOCATION_IS_LIVE')
})
