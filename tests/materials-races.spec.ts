import type { Page } from '@playwright/test'
import { test, expect } from './fixtures.ts'
import { mockRealtime } from './realtime-mock.ts'

// «Материалы» when the network is slow, the clicks are quick or the cards are many (docs/materials.md, docs/world-and-rules.md),
// and how the forms save themselves (docs/autosave.md)

const at = '2026-12-23T12:00:00.000Z'
const PICTURE = '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800"/>'

// Answers wait until the test lets them go
function createGate() {
  let open = () => {}
  const opened = new Promise<void>((resolve) => (open = resolve))
  return { open, opened }
}

// Two locations with three maps each and two articles, in memory. A write waits for its gate before it changes anything.
async function mockMaterials(page: Page) {
  const createMap = (location: number, map: number) => ({
    id: `map-${location}-${map}`,
    location_id: `location-${location}`,
    label: `Карта ${map}`,
    storage_path: `map-${location}-${map}.svg`,
    sort_order: map - 1,
    is_open_to_players: false,
    created_at: at,
  })
  const state = {
    locations: [1, 2].map((number) => ({
      location_id: `location-${number}`,
      description: '',
      is_open_to_players: false,
      updated_at: at,
      locations: {
        title: `Локация ${number}`,
        location_maps: [1, 2, 3].map((map) => createMap(number, map)),
        location_photos: [],
        location_players: [] as { profile_id: string }[],
        location_master_notes: null as { content: string } | null,
      },
    })),
    articles: [1, 2].map((number) => ({
      id: `article-${number}`,
      title: `Статья ${number}`,
      body: 'Текст',
      image_path: null,
      is_open_to_players: false,
      created_at: at,
      updated_at: at,
    })),
    calls: [] as string[],
    // How long a read takes, in turn; then at once
    readDelays: [] as number[],
    failLabels: false,
    failTexts: false,
    failOpening: false,
    loseCreateAnswer: false,
    gates: {} as Record<string, Promise<void> | undefined>,
  }
  const realtime = await mockRealtime(page)
  const pass = async (name: string) => {
    state.calls.push(name)
    await state.gates[name]
  }
  await page.route(/\/rest\/v1\/scenes\?/, (route) => route.fulfill({ json: [] }))
  await page.route(/\/storage\/v1\/object\//, (route) => route.fulfill({ contentType: 'image/svg+xml', body: PICTURE }))
  await page.route(/\/rest\/v1\/location_materials\?/, async (route) => {
    const json = structuredClone(state.locations)
    await new Promise((resolve) => setTimeout(resolve, state.readDelays.shift() ?? 0))
    await route.fulfill({ json })
  })
  await page.route(/\/rest\/v1\/location_maps\?/, async (route) => {
    const id = new URL(route.request().url()).searchParams.get('id')?.replace('eq.', '')
    const changes = route.request().postDataJSON()
    await pass('label' in changes ? 'label' : 'order')
    if ('label' in changes && state.failLabels) return route.fulfill({ status: 400, json: { message: 'Refused' } })
    const map = state.locations.flatMap((row) => row.locations.location_maps).find((item) => item.id === id)!
    Object.assign(map, changes)
    await route.fulfill({ json: map })
  })
  await page.route('**/rest/v1/rpc/set_location_map_access', async (route) => {
    const { p_map_id: id, p_is_open: isOpen } = route.request().postDataJSON()
    await pass('access')
    const map = state.locations.flatMap((row) => row.locations.location_maps).find((item) => item.id === id)!
    map.is_open_to_players = isOpen
    await route.fulfill({ status: 204 })
  })
  await page.route('**/rest/v1/rpc/set_location_access', async (route) => {
    const { p_location_id: id, p_profile_ids: players } = route.request().postDataJSON() as {
      p_location_id: string
      p_profile_ids: string[] | null
    }
    await pass('open')
    if (state.failOpening) return route.fulfill({ status: 400, json: { message: 'Refused' } })
    const row = state.locations.find((item) => item.location_id === id)!
    row.is_open_to_players = players === null
    row.locations.location_players = (players ?? []).map((profile_id) => ({ profile_id }))
    await route.fulfill({ status: 204 })
  })
  await page.route('**/rest/v1/rpc/save_location', async (route) => {
    const { p_id, p_title: title, p_description: description, p_notes: notes } = route.request().postDataJSON()
    await pass(p_id ? 'texts' : 'create')
    if (state.failTexts) return route.fulfill({ status: 400, json: { message: 'Refused' } })
    const id = p_id ?? `location-${state.locations.length + 1}`
    if (!p_id) {
      const empty = structuredClone(state.locations[0])
      Object.assign(empty.locations, { location_maps: [], location_master_notes: null })
      state.locations.push({ ...empty, location_id: id, is_open_to_players: false })
    }
    const row = state.locations.find((item) => item.location_id === id)!
    row.description = description
    row.locations.title = title
    row.locations.location_master_notes = { content: notes }
    if (state.loseCreateAnswer && !p_id) return route.abort()
    await route.fulfill({ json: id })
  })
  await page.route(/\/rest\/v1\/world_articles\?/, async (route) => {
    const id = new URL(route.request().url()).searchParams.get('id')?.replace('eq.', '')
    if (route.request().method() === 'GET') return route.fulfill({ json: state.articles })
    if (route.request().method() === 'DELETE') {
      await pass('delete')
      state.articles = state.articles.filter((article) => article.id !== id)
      return route.fulfill({ status: 204 })
    }
    await pass('texts')
    const article = state.articles.find((item) => item.id === id)!
    Object.assign(article, route.request().postDataJSON())
    await route.fulfill({ json: { id } })
  })
  return { state, realtime }
}

const card = (page: Page, index: number) => page.getByTestId('materials-card').nth(index)
// The list next to what is open
const listItem = (page: Page, index: number) => page.getByTestId('materials-list-item').nth(index)

async function editLocation(page: Page) {
  await page.goto('./#/materials')
  await card(page, 0).click()
  await page.getByTestId('materials-edit').click()
  await expect(page.getByTestId('materials-map-label')).toHaveCount(3)
}

// «Все» in the open choice of players, there is one at a time
async function chooseEveryone(page: Page) {
  await page.locator('[data-testid="materials-recipient"][data-profile-id="all"]').click()
  await page.getByTestId('materials-recipients-save').click()
}

test('Many cards scroll and keep their shape', async ({ asMaster: page }) => {
  const { state } = await mockMaterials(page)
  state.locations = Array.from({ length: 30 }, (_, index) => ({
    ...structuredClone(state.locations[0]),
    location_id: `location-${index + 1}`,
  }))
  await page.goto('./#/materials')
  await expect(card(page, 29)).toBeAttached()
  const { width, height } = (await card(page, 0).boundingBox())!
  expect(width / height).toBeCloseTo(1.5, 1)
})

test('Text typed while a location is being saved stays in the form', async ({ asMaster: page }) => {
  const { state } = await mockMaterials(page)
  await editLocation(page)
  const gate = createGate()
  state.gates.texts = gate.opened
  // Saved by itself: a press would race with that
  await page.getByTestId('materials-description-input').fill('Начало')
  await expect.poll(() => state.calls).toEqual(['texts'])
  await page.getByTestId('materials-description-input').fill('Начало и конец')
  gate.open()
  // What came later is saved by itself, and the form stays open
  await expect.poll(() => state.locations[0].description).toBe('Начало и конец')
  await expect(page.getByTestId('materials-save')).toHaveAttribute('data-save-state', 'saved')
  await expect(page.getByTestId('materials-description-input')).toHaveValue('Начало и конец')
})

test('Text typed while an article is being saved stays in the form', async ({ asMaster: page }) => {
  const { state } = await mockMaterials(page)
  await page.goto('./#/materials')
  await page.getByTestId('materials-tab-world').click()
  await card(page, 0).click()
  await page.getByTestId('materials-edit').click()
  const gate = createGate()
  state.gates.texts = gate.opened
  await page.getByTestId('materials-body-input').fill('Начало')
  await expect.poll(() => state.calls).toEqual(['texts'])
  await page.getByTestId('materials-body-input').fill('Начало и конец')
  gate.open()
  await expect.poll(() => state.articles[0].body).toBe('Начало и конец')
  await expect(page.getByTestId('materials-body-input')).toHaveValue('Начало и конец')
})

test('The question of one article does not delete another one', async ({ asMaster: page }) => {
  const { state } = await mockMaterials(page)
  await page.goto('./#/materials')
  await page.getByTestId('materials-tab-world').click()
  await card(page, 0).click()
  await page.getByTestId('materials-article-delete').click()
  await expect(page.getByTestId('materials-article-delete')).toHaveAttribute('data-confirm', 'true')
  await listItem(page, 1).click()
  await expect(page.getByTestId('materials-article-delete')).toHaveAttribute('data-confirm', 'false')
  expect(state.calls).toEqual([])
})

test('A press right after a map label is typed is not lost', async ({ asMaster: page }) => {
  const { state } = await mockMaterials(page)
  await editLocation(page)
  const gate = createGate()
  state.gates.label = gate.opened
  await page.getByTestId('materials-map-label').first().fill('Вход')
  await page.getByTestId('materials-map-access').first().click()
  expect(state.calls).toEqual(['label'])
  gate.open()
  await expect(page.getByTestId('materials-form-map').first()).toHaveAttribute('data-open', 'true')
  expect(state.locations[0].locations.location_maps[0]).toMatchObject({ label: 'Вход', is_open_to_players: true })
})

test('A map label that is being typed survives a reread', async ({ asMaster: page }) => {
  const { state, realtime } = await mockMaterials(page)
  await editLocation(page)
  const label = page.getByTestId('materials-map-label')
  await label.first().fill('Вхо')
  state.locations[0].locations.location_maps[1].label = 'Подвал'
  realtime.update('materials_refresh', { id: 1, revision: crypto.randomUUID() })
  await expect(label.nth(1)).toHaveValue('Подвал')
  await expect(label.first()).toHaveValue('Вхо')
})

test('Leaving waits for a map label and stays if it was not saved', async ({ asMaster: page }) => {
  const { state } = await mockMaterials(page)
  state.failLabels = true
  await editLocation(page)
  let gate = createGate()
  state.gates.label = gate.opened
  const label = page.getByTestId('materials-map-label').first()
  await label.fill('Вход')
  await page.getByTestId('header-table-link').click()
  await expect(page.getByTestId('materials-form')).toBeVisible()
  gate.open()
  await expect(page.getByTestId('materials-map-error')).toBeVisible()
  await expect(label).toHaveValue('Вход')

  state.failLabels = false
  gate = createGate()
  state.gates.label = gate.opened
  await label.focus()
  await page.getByTestId('header-characters-link').click()
  await expect(page.getByTestId('materials-form')).toBeVisible()
  gate.open()
  await expect(page.getByTestId('materials-screen')).toHaveCount(0)
  expect(state.locations[0].locations.location_maps[0].label).toBe('Вход')
})

test('Quick moves of a map count from the new order even when a signal replaces the read', async ({
  asMaster: page,
}) => {
  const { state, realtime } = await mockMaterials(page)
  await editLocation(page)
  state.readDelays = [600, 1200]
  const down = page.getByTestId('materials-map-down')
  await down.first().click()
  await expect.poll(() => state.readDelays.length).toBe(1)
  realtime.update('materials_refresh', { id: 1, revision: crypto.randomUUID() })
  await expect(down.first()).toBeEnabled()
  // The moved map is the second one now
  await down.nth(1).click()
  await expect
    .poll(() =>
      state.locations[0].locations.location_maps
        .toSorted((a, b) => a.sort_order - b.sort_order)
        .map((map) => map.label),
    )
    .toEqual(['Карта 2', 'Карта 3', 'Карта 1'])
})

test('A small window keeps the open form, its text and its question', async ({ asMaster: page }) => {
  const { state } = await mockMaterials(page)
  state.failTexts = true
  await editLocation(page)
  await page.getByTestId('materials-description-input').fill('Недописанное')
  await expect(page.getByTestId('materials-form-error')).toBeVisible()
  await page.setViewportSize({ width: 1100, height: 800 })
  await expect(page.getByTestId('materials-description-input')).toHaveValue('Недописанное')
  await page.setViewportSize({ width: 1280, height: 800 })
  await expect(page.getByTestId('materials-description-input')).toHaveValue('Недописанное')

  await listItem(page, 1).click()
  await expect(page.getByTestId('leave-dialog')).toBeVisible()
  await page.setViewportSize({ width: 1100, height: 800 })
  await expect(page.getByTestId('leave-dialog')).toBeVisible()
  await page.setViewportSize({ width: 1280, height: 800 })
  await expect(page.getByTestId('leave-dialog')).toBeVisible()
})

test('The browser asks before a reload only when the form has unsaved text', async ({ asMaster: page }) => {
  const { state } = await mockMaterials(page)
  // The save does not end, so the text is still not on the server
  state.gates.texts = createGate().opened
  await editLocation(page)
  let asked = 0
  page.on('dialog', (dialog) => {
    asked += 1
    void dialog.accept()
  })
  await page.getByTestId('materials-description-input').click()
  await page.reload()
  expect(asked).toBe(0)

  await card(page, 0).click()
  await page.getByTestId('materials-edit').click()
  await page.getByTestId('materials-description-input').pressSequentially('Текст')
  await page.reload()
  expect(asked).toBe(1)
})

test('An old error does not cancel leaving that waits for another save', async ({ asMaster: page }) => {
  const { state } = await mockMaterials(page)
  await editLocation(page)
  // Not a picture: the photo is refused before it is sent
  await page
    .getByTestId('materials-photo-upload-input')
    .setInputFiles({ name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('broken') })
  await expect(page.getByTestId('materials-photo-error')).toBeVisible()
  const gate = createGate()
  state.gates.access = gate.opened
  await page.getByTestId('materials-map-access').first().click()
  await expect.poll(() => state.calls).toEqual(['access'])
  await page.getByTestId('header-characters-link').click()
  await expect(page.getByTestId('materials-form')).toBeVisible()
  gate.open()
  await expect(page.getByTestId('materials-screen')).toHaveCount(0)
})

test('What is open takes the main block, the list moves aside and the focus follows', async ({ asMaster: page }) => {
  await mockMaterials(page)
  await page.goto('./#/materials')
  await card(page, 0).click()
  const view = page.getByTestId('materials-view')
  await expect(page.getByTestId('materials-view-title')).toBeFocused()
  await expect(page.getByTestId('materials-card')).toHaveCount(0)
  await expect(listItem(page, 0)).toHaveClass(/is-selected/)
  const main = (await view.boundingBox())!
  const list = (await page.getByTestId('materials-list').boundingBox())!
  expect(main.width).toBeGreaterThan(list.width * 2)
  expect(main.x).toBeLessThan(list.x)
  // Empty sections keep their headings
  await expect(page.getByTestId('materials-description-empty')).toBeVisible()
  await expect(page.getByTestId('materials-notes-empty')).toBeVisible()
  await expect(page.getByTestId('materials-map')).toHaveCount(3)

  // The pressed row stays, and so does the focus
  await listItem(page, 1).getByTestId('materials-list-open').click()
  await expect(view).toHaveAttribute('data-location-id', 'location-2')
  await expect(listItem(page, 1).getByTestId('materials-list-open')).toBeFocused()

  await page.getByTestId('materials-edit').click()
  await expect(page.getByTestId('materials-title-input')).toBeFocused()
  await page.getByTestId('materials-cancel').click()
  await expect(view).toHaveAttribute('data-location-id', 'location-2')
  await page.getByTestId('materials-close').click()
  await expect(page.getByTestId('materials-list')).toHaveCount(0)
  await expect(card(page, 1)).toBeFocused()
})

test('The eye opens a location from the header and from the list', async ({ asMaster: page }) => {
  const { state } = await mockMaterials(page)
  await page.goto('./#/materials')
  await card(page, 0).click()
  const tooltip = page.getByTestId('materials-access-tooltip')
  await expect(tooltip).toBeHidden()
  await page.getByTestId('materials-access-toggle').hover()
  await expect(tooltip).toBeVisible()
  await page.getByTestId('materials-access-toggle').click()
  await chooseEveryone(page)
  await expect(page.getByTestId('materials-access')).toHaveAttribute('data-lit', 'true')
  await expect(listItem(page, 0)).toHaveAttribute('data-open', 'true')
  await page.getByTestId('materials-view-title').hover()
  await expect(tooltip).toBeHidden()
  // From the keyboard too
  await page.getByTestId('materials-edit').focus()
  await page.keyboard.press('Shift+Tab')
  await expect(page.getByTestId('materials-access-toggle')).toBeFocused()
  await expect(tooltip).toBeVisible()

  // Another location, without leaving this one
  await listItem(page, 1).getByTestId('materials-list-access').click()
  await chooseEveryone(page)
  await expect(listItem(page, 1)).toHaveAttribute('data-open', 'true')
  await expect(page.getByTestId('materials-view')).toHaveAttribute('data-location-id', 'location-1')
  expect(state.locations.map((row) => row.is_open_to_players)).toEqual([true, true])

  state.failOpening = true
  await listItem(page, 1).getByTestId('materials-list-access').click()
  await chooseEveryone(page)
  await expect(page.getByTestId('materials-view-message')).toBeVisible()
  await expect(listItem(page, 1)).toHaveAttribute('data-open', 'true')
})

test('The list next to a form does not touch its unsaved text', async ({ asMaster: page }) => {
  await mockMaterials(page)
  await editLocation(page)
  await page.getByTestId('materials-description-input').fill('Недописанное')
  await listItem(page, 1).getByTestId('materials-list-access').click()
  await chooseEveryone(page)
  await expect(listItem(page, 1)).toHaveAttribute('data-open', 'true')
  await expect(page.getByTestId('materials-description-input')).toHaveValue('Недописанное')
})

test('Quick changes of access of different locations are all saved', async ({ asMaster: page }) => {
  const { state } = await mockMaterials(page)
  state.locations = [1, 2, 3].map((number) => ({
    ...structuredClone(state.locations[0]),
    location_id: `location-${number}`,
  }))
  await page.goto('./#/materials')
  await card(page, 0).click()
  const gate = createGate()
  state.gates.open = gate.opened
  for (const index of [0, 1, 2]) {
    await listItem(page, index).getByTestId('materials-list-access').click()
    await chooseEveryone(page)
  }
  // Its access is still on the way: the choice does not open again
  await listItem(page, 1).getByTestId('materials-list-access').click({ force: true })
  await expect(page.getByTestId('materials-recipients')).toHaveCount(0)
  expect(state.calls).toEqual(['open'])
  gate.open()
  for (const index of [0, 1, 2]) await expect(listItem(page, index)).toHaveAttribute('data-open', 'true')
  expect(state.calls).toEqual(['open', 'open', 'open'])
})

test('A new location takes the focus from the list and gives it back', async ({ asMaster: page }) => {
  await mockMaterials(page)
  await page.goto('./#/materials')
  await card(page, 0).click()
  await page.getByTestId('materials-list-add').click()
  await expect(page.getByTestId('materials-title-input')).toBeFocused()
  await page.getByTestId('materials-cancel').click()
  await expect(page.getByTestId('materials-add')).toBeFocused()
})

const saveButton = (page: Page) => page.getByTestId('materials-save')

test('The save button works only while there is something to save', async ({ asMaster: page }) => {
  const { state } = await mockMaterials(page)
  state.locations[0].is_open_to_players = true
  await editLocation(page)
  await expect(saveButton(page)).toBeDisabled()
  await expect(saveButton(page)).toHaveAttribute('data-save-state', 'saved')
  const description = page.getByTestId('materials-description-input')
  await description.fill('Описание')
  await expect(saveButton(page)).toBeEnabled()
  await expect(saveButton(page)).toHaveAttribute('data-save-state', 'dirty')
  await description.fill('')
  await expect(saveButton(page)).toBeDisabled()

  const gate = createGate()
  state.gates.texts = gate.opened
  await description.fill('Описание')
  // Players see this location: the text goes when the field is left
  await page.getByTestId('materials-notes-input').focus()
  await expect(saveButton(page)).toHaveAttribute('data-save-state', 'saving')
  gate.open()
  await expect(saveButton(page)).toHaveAttribute('data-save-state', 'saved')
  expect(state.calls).toEqual(['texts'])
})

test('Players do not get an unfinished text of an open location, not even with the notes', async ({
  asMaster: page,
}) => {
  const { state } = await mockMaterials(page)
  state.locations[0].is_open_to_players = true
  await editLocation(page)
  await page.getByTestId('materials-notes-input').fill('Заметка')
  await expect.poll(() => state.locations[0].locations.location_master_notes?.content).toBe('Заметка')
  const gate = createGate()
  state.gates.texts = gate.opened
  await page.getByTestId('materials-notes-input').fill('Заметка 2')
  await expect.poll(() => state.calls).toEqual(['texts', 'texts'])
  // Typed while the notes are on their way
  await page.getByTestId('materials-description-input').fill('Недопис')
  gate.open()
  await expect.poll(() => state.locations[0].locations.location_master_notes?.content).toBe('Заметка 2')
  await page.waitForTimeout(900)
  expect(state.locations[0].description).toBe('')
  expect(state.calls).toHaveLength(2)
  await expect(saveButton(page)).toHaveAttribute('data-save-state', 'dirty')

  await page.getByTestId('materials-description-input').fill('Дописано')
  await page.getByTestId('materials-notes-input').focus()
  await expect.poll(() => state.locations[0].description).toBe('Дописано')
})

test('An erased title keeps the old one on the server, and leaving during a save ends with the question', async ({
  asMaster: page,
}) => {
  const { state } = await mockMaterials(page)
  await editLocation(page)
  const gate = createGate()
  state.gates.texts = gate.opened
  await page.getByTestId('materials-description-input').fill('Описание')
  await expect.poll(() => state.calls).toEqual(['texts'])
  await page.getByTestId('materials-title-input').fill('')
  await page.getByTestId('header-characters-link').click()
  gate.open()
  await expect(page.getByTestId('leave-dialog')).toBeVisible()
  expect(state.locations[0]).toMatchObject({ description: 'Описание', locations: { title: 'Локация 1' } })
  // Nothing to save without the title: the form stays and says so
  await page.getByTestId('leave-dialog-save').click()
  await expect(page.getByTestId('leave-dialog')).toHaveCount(0)
  await expect(page.getByTestId('materials-form-missing')).toBeVisible()
  await page.getByTestId('materials-title-input').fill('Новое название')
  await page.getByTestId('header-characters-link').click()
  await expect(page.getByTestId('materials-screen')).toHaveCount(0)
  expect(state.locations[0].locations.title).toBe('Новое название')
})

test('Leaving saves what was typed without a question', async ({ asMaster: page }) => {
  const { state } = await mockMaterials(page)
  state.locations[0].is_open_to_players = true
  await editLocation(page)
  await page.getByTestId('materials-description-input').fill('Описание')
  await page.getByTestId('materials-cancel').click()
  await expect(page.getByTestId('materials-form')).toHaveCount(0)
  await expect(page.getByTestId('materials-view')).toContainText('Описание')
  expect(state.calls).toEqual(['texts'])
})

test('A refused text is not sent again until it changes, and leaving asks', async ({ asMaster: page }) => {
  const { state } = await mockMaterials(page)
  await editLocation(page)
  state.failTexts = true
  await page.getByTestId('materials-description-input').fill('Описание')
  await expect(saveButton(page)).toHaveAttribute('data-save-state', 'error')
  await page.waitForTimeout(1200)
  await page.getByTestId('materials-notes-input').focus()
  await page.waitForTimeout(300)
  expect(state.calls).toEqual(['texts'])
  await page.getByTestId('materials-cancel').click()
  await page.getByTestId('leave-dialog-stay').click()
  state.failTexts = false
  await saveButton(page).click()
  await expect(saveButton(page)).toHaveAttribute('data-save-state', 'saved')
  expect(state.locations[0].description).toBe('Описание')
})

test('A new location is made only by the button; «Отмена» and leaving create nothing', async ({ asMaster: page }) => {
  const { state } = await mockMaterials(page)
  await page.goto('./#/materials')
  await page.getByTestId('materials-add').click()
  await expect(saveButton(page)).toBeDisabled()
  await page.getByTestId('materials-title-input').fill('Локация 3')
  const description = page.getByTestId('materials-description-input')
  await description.focus()
  await page.waitForTimeout(900)
  expect(state.calls).toEqual([])
  await page.getByTestId('header-characters-link').click()
  await page.getByTestId('leave-dialog-stay').click()
  await page.getByTestId('materials-cancel').click()
  await expect(page.getByTestId('materials-form')).toHaveCount(0)
  await page.waitForTimeout(500)
  expect(state.calls).toEqual([])

  await page.getByTestId('materials-add').click()
  await page.getByTestId('materials-title-input').fill('Локация 3')
  const gate = createGate()
  state.gates.create = gate.opened
  await saveButton(page).click()
  await expect.poll(() => state.calls).toEqual(['create'])
  await description.pressSequentially('Описание')
  gate.open()
  // Typed while it was being made: it goes to the same record by itself
  await expect.poll(() => state.locations[2]?.description).toBe('Описание')
  await expect(description).toBeFocused()
  await expect(page.getByTestId('materials-map-upload')).toBeVisible()
  expect(state.calls.filter((call) => call === 'create')).toHaveLength(1)
})

test('A lost answer to a new location is not tried again without the button', async ({ asMaster: page }) => {
  const { state } = await mockMaterials(page)
  state.loseCreateAnswer = true
  await page.goto('./#/materials')
  await page.getByTestId('materials-add').click()
  await page.getByTestId('materials-title-input').fill('Локация 3')
  await saveButton(page).click()
  await expect(saveButton(page)).toHaveAttribute('data-save-state', 'error')
  await page.getByTestId('materials-description-input').fill('Описание')
  await page.getByTestId('materials-notes-input').focus()
  await page.waitForTimeout(900)
  expect(state.calls).toEqual(['create'])
})
