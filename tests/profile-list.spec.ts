// Inner sections with a list of players that differs from the one in the test project
import { test, expect } from './fixtures.ts'
import type { Page } from '@playwright/test'
import { mockActiveScene, PhoneMock } from './phone-mock.ts'

// The master stays real: the session is matched to the profile by email
async function mockPlayers(page: Page, count: number, wait?: Promise<void>) {
  await page.route('**/rest/v1/profiles?*', async (route) => {
    const response = await route.fetch()
    const list = (await response.json()) as { id: string }[]
    await wait
    const players = Array.from({ length: count }, (_, index) => ({
      id: `player_${index + 1}`,
      name: `Игрок ${index + 1}`,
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

test('стол мастера открывается и без игроков', async ({ asMaster }) => {
  await mockPlayers(asMaster, 0)
  await asMaster.goto('./#/table')
  await expect(asMaster.getByTestId('character-pane-empty')).toBeVisible()
  await expect(asMaster.getByTestId('character-card')).toHaveCount(0)
})
