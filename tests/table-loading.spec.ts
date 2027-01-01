// The table while it does not know yet what is on it (docs/game-table.md, «Загрузка сцены»)
import type { Page, Route } from '@playwright/test'
import { test, expect } from './fixtures.ts'
import { mockRealtime } from './realtime-mock.ts'

const SCENE_ID = '00000000-0000-4000-8000-000000000083'

const activeState = {
  active_scene_id: SCENE_ID,
  active_map_id: null,
  scene_line_text: 'Строка сцены',
  updated_at: new Date().toISOString(),
}
const scene = {
  id: SCENE_ID,
  title: 'Сцена 1',
  location_id: '00000000-0000-4000-8000-000000000001',
  status: 'active',
  selected_map_id: null,
  player_ids: null,
  scene_line_text: 'Строка сцены',
  shown_photo_id: null,
  shown_location_photo_id: null,
  shown_handout_id: null,
}

// An answer that waits until the test lets it through
function gate() {
  let open = () => {}
  const opened = new Promise<void>((resolve) => (open = resolve))
  return { open, opened }
}

async function mockScene(page: Page, answer: (route: Route) => Promise<void>) {
  // The master also asks who knows the location
  await page.route('**/rest/v1/locations?*location_materials*', (route) =>
    route.fulfill({ json: { location_materials: null, location_players: [] } }),
  )
  await page.route('**/rest/v1/scenes*', (route) =>
    route.request().url().includes('select=*&id=') ? answer(route) : route.fulfill({ json: [] }),
  )
}

const screen = (page: Page) => page.getByTestId('table-screen')

async function expectLoaderUntilRead(page: Page) {
  await mockRealtime(page)
  const state = gate()
  const data = gate()
  await page.route('**/rest/v1/table_state*', async (route) => {
    await state.opened
    await route.fulfill({ json: activeState })
  })
  await mockScene(page, async (route) => {
    await data.opened
    await route.fulfill({ json: scene })
  })
  await page.goto('./#/table')

  for (const release of [state.open, data.open]) {
    await expect(page.getByTestId('table-loading')).toBeVisible()
    await expect(page.getByTestId('waiting-view')).toHaveCount(0)
    await expect(page.getByTestId('scene-title')).toHaveText('')
    await expect(page.getByTestId('scene-line')).not.toContainText('Строка сцены')
    release()
  }
  await expect(page.getByTestId('table-loading')).toHaveCount(0)
  await expect(screen(page)).toHaveAttribute('data-scene-state', 'active')
  await expect(page.getByTestId('scene-title')).toHaveText('Сцена 1')
}

test('мастер: пока стол и сцена читаются, виден лодер, а не ожидание', async ({ asMaster }) => {
  await expectLoaderUntilRead(asMaster)
})

test('игрок: пока стол и сцена читаются, виден лодер, а не ожидание', async ({ asPlayer }) => {
  await expectLoaderUntilRead(asPlayer)
})

for (const table of ['table_state', 'scenes'] as const) {
  test(`не прочиталось (${table}): ошибка и «Повторить»`, async ({ asPlayer: page }) => {
    await mockRealtime(page)
    let broken = true
    const answer = (route: Route, json: object) =>
      broken ? route.fulfill({ status: 500, json: { message: 'broken' } }) : route.fulfill({ json })
    await page.route('**/rest/v1/table_state*', (route) =>
      table === 'table_state' ? answer(route, activeState) : route.fulfill({ json: activeState }),
    )
    await mockScene(page, (route) => (table === 'scenes' ? answer(route, scene) : route.fulfill({ json: scene })))
    await page.goto('./#/table')

    await expect(page.getByTestId('table-load-error')).toBeVisible()
    await expect(page.getByTestId('waiting-view')).toHaveCount(0)
    await expect(page.getByTestId('table-error')).toHaveCount(0)
    broken = false
    await page.getByTestId('table-load-retry').click()
    await expect(screen(page)).toHaveAttribute('data-scene-state', 'active')
    await expect(page.getByTestId('table-load-error')).toHaveCount(0)
  })
}
