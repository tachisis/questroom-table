// Inner sections with a list of players that differs from the one in the test project
import { test, expect } from './fixtures.ts'
import type { Page } from '@playwright/test'
import { mockActiveScene, PhoneMock } from './phone-mock.ts'
import { mockRealtime } from './realtime-mock.ts'
import { OTHER_PLAYER_ID, PLAYER_ID } from './test-profiles.ts'

// The master stays real: the session is matched to the profile by email
async function mockPlayers(page: Page, count: number, wait?: Promise<void>, name?: string) {
  await page.route('**/rest/v1/profiles?*', async (route) => {
    const response = await route.fetch()
    const list = (await response.json()) as { id: string }[]
    await wait
    const players = Array.from({ length: count }, (_, index) => ({
      id: `player_${index + 1}`,
      name: name ?? `Игрок ${index + 1}`,
      icon: null,
      email: `${index + 1}@example.test`,
    }))
    await route.fulfill({ json: [...list.filter((profile) => profile.id === 'master'), ...players] })
  })
}

// .auth/master.json keeps the list saved at sign-in
const forgetSavedList = (page: Page) => page.addInitScript(() => localStorage.removeItem('questroom.profiles'))

const idsOf = (page: Page, testId: string) =>
  page.getByTestId(testId).evaluateAll((items) => items.map((item) => (item as HTMLElement).dataset.profileId))

test.beforeEach(async ({ asMaster }) => {
  await forgetSavedList(asMaster)
  await new PhoneMock().install(asMaster)
  await mockActiveScene(asMaster)
})

// The session check may still be reading the list when the test ends
test.afterEach(({ asMaster }) => asMaster.unrouteAll({ behavior: 'ignoreErrors' }))

test('стол мастера показывает шестерых игроков, даже если список пришёл позже стола', async ({ asMaster }) => {
  let release = () => {}
  await mockPlayers(asMaster, 6, new Promise<void>((resolve) => (release = resolve)))
  await asMaster.goto('./#/table')
  await expect(asMaster.getByTestId('character-pane-empty')).toBeVisible()
  await asMaster.getByTestId('master-panel-toggle').click()
  await asMaster.locator('[data-testid="master-panel-tab"][data-tab="stats"]').click()
  release()

  const ids = [1, 2, 3, 4, 5, 6].map((n) => `player_${n}`)
  await expect.poll(() => idsOf(asMaster, 'character-tab')).toEqual(ids)
  await expect(asMaster.getByTestId('character-card')).toHaveAttribute('data-profile-id', 'player_1')
  expect(await idsOf(asMaster, 'master-panel-recipient')).toEqual(['all', ...ids])
  await expect(asMaster.locator('[data-testid="master-panel-recipient"][data-selected="true"]')).toHaveCount(7)
})

test('восемь игроков стоят на столе мастера в два ряда, длинное имя обрезано', async ({ asMaster }) => {
  await mockPlayers(asMaster, 8, undefined, 'Щщщщщщщщщщ')
  await asMaster.goto('./#/table')
  await asMaster.getByTestId('master-panel-toggle').click()
  await asMaster.locator('[data-testid="master-panel-tab"][data-tab="stats"]').click()
  await expect(asMaster.getByTestId('master-panel-recipient')).toHaveCount(9)
  // «Все» takes the first place among the players, two in a row
  for (const [testId, rowCount] of [
    ['character-tab', 2],
    ['master-panel-recipient', 5],
  ] as const) {
    const tabs = asMaster.getByTestId(testId)
    const rows = await tabs.evaluateAll((items) => new Set(items.map((item) => item.getBoundingClientRect().top)).size)
    expect(rows, testId).toBe(rowCount)
    expect(await tabs.evaluateAll((items) => items.filter((item) => item.scrollWidth > item.clientWidth).length)).toBe(
      0,
    )
  }
  await expect(asMaster.getByTestId('character-tab').last()).toHaveAttribute('title', 'Щщщщщщщщщщ')
})

test('стол мастера открывается и без игроков', async ({ asMaster }) => {
  await mockPlayers(asMaster, 0)
  await asMaster.goto('./#/table')
  await expect(asMaster.getByTestId('character-pane-empty')).toBeVisible()
  await expect(asMaster.getByTestId('character-card')).toHaveCount(0)
})

// The real list with the removal the test asks for. What the server hides is checked by supabase/tests/archived-players.sql
async function mockRemoval(page: Page) {
  const removal = { id: '', isHidden: false }
  await page.route('**/rest/v1/profiles?*', async (route) => {
    const response = await route.fetch()
    const list = (await response.json()) as { id: string }[]
    await route.fulfill({
      json: removal.isHidden
        ? list.filter(({ id }) => id !== removal.id)
        : list.map((profile) => (profile.id === removal.id ? { ...profile, archived_at: '2026-01-01' } : profile)),
    })
  })
  return removal
}

test('убранный игрок сразу пропадает со стола мастера, а его имя в журнале остаётся', async ({ asMaster: page }) => {
  const realtime = await mockRealtime(page)
  const removal = await mockRemoval(page)
  await page.route('**/rest/v1/rolls*', (route) =>
    route.fulfill({
      json: [
        { id: 'r1', profile_id: OTHER_PLAYER_ID, value: 7, label: null, stat_value: null, created_at: '2026-01-01' },
      ],
    }),
  )
  await page.goto('./#/table')
  const tab = page.locator(`[data-testid="character-tab"][data-profile-id="${OTHER_PLAYER_ID}"]`)
  await tab.click()
  await expect(page.getByTestId('character-card')).toHaveAttribute('data-profile-id', OTHER_PLAYER_ID)
  const roll = page.locator('[data-roll-id="r1"]')
  await expect(roll).toBeVisible()
  const rollText = await roll.innerText()

  removal.id = OTHER_PLAYER_ID
  realtime.update('profile_list_refresh', { id: 1 })
  await expect(tab).toHaveCount(0)
  await expect(page.getByTestId('character-card')).not.toHaveAttribute('data-profile-id', OTHER_PLAYER_ID)
  expect(await roll.innerText()).toBe(rollText)
})

test('игрок, которого убрали, сразу оказывается на входе, и его плитки там нет', async ({ asPlayer: page }) => {
  const realtime = await mockRealtime(page)
  const removal = await mockRemoval(page)
  // The session of storageState is shared with the other tests, so the server must not revoke it
  await page.route('**/auth/v1/logout*', (route) => route.fulfill({ status: 204 }))
  await page.goto('./#/table')
  await expect(page.getByTestId('table-screen')).toBeVisible()

  removal.id = PLAYER_ID
  removal.isHidden = true
  realtime.update('profile_list_refresh', { id: 1 })
  await expect(page.locator('[data-testid="profile-tile"][data-profile-id="master"]')).toBeEnabled()
  await expect(page.locator(`[data-testid="profile-tile"][data-profile-id="${PLAYER_ID}"]`)).toHaveCount(0)
  await expect(page.getByTestId('table-screen')).toHaveCount(0)
  await page.reload()
  await expect(page.locator('[data-testid="profile-tile"][data-profile-id="master"]')).toBeEnabled()
})
