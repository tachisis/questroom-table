// The master's words about a change of a stat, as the player sees them. The changes are mocked.
import type { Page } from '@playwright/test'
import { test, expect } from './fixtures.ts'
import { mockActiveScene, PhoneMock } from './phone-mock.ts'
import { PLAYER_ID } from './test-profiles.ts'

const LONGEST_REASON = 'Длинная причина. '.repeat(8).slice(0, 120)

async function mockChanges(page: Page) {
  const change = (id: string, stat: string, delta: number, reason: string, secondsAgo: number) => ({
    id,
    stat,
    delta,
    reason,
    created_at: new Date(Date.now() - secondsAgo * 1000).toISOString(),
    profile_id: PLAYER_ID,
  })
  const changes = [
    change('change-3', 'mental', -2, 'Причина 2', 20),
    change('change-2', 'sleep', -1, LONGEST_REASON, 24),
    change('change-1', 'physical', 1, '', 28),
  ]
  await new PhoneMock().install(page)
  await mockActiveScene(page)
  await page.route(/\/rest\/v1\/stat_changes(\?|$)/, (route) => route.fulfill({ json: changes }))
}

test('Reasons stand above their rows one at a time and stay closed in another section and back', async ({
  asPlayer: page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await mockChanges(page)
  await page.goto('./#/table')
  const reason = page.getByTestId('stat-reason')
  const stat = (name: string) => page.locator(`[data-testid="character-stat"][data-stat="${name}"]`)
  await expect(reason).toHaveCount(1)
  await expect(reason).toHaveAttribute('data-stat', 'mental')
  await expect(stat('physical')).toHaveAttribute('data-delta', '1')

  // From the keyboard the focus goes on to the next reason, and after the last one to the stats
  await reason.getByTestId('stat-reason-close').press('Enter')
  await expect(reason).toHaveAttribute('data-stat', 'sleep')
  await expect(reason.getByTestId('stat-reason-close')).toBeFocused()
  // Narrow, at the right end of the row, above the difference
  const sleepRow = (await stat('sleep').boundingBox())!
  const tooltip = (await reason.boundingBox())!
  expect(tooltip.width).toBeLessThanOrEqual(120)
  expect(tooltip.x + tooltip.width).toBeCloseTo(sleepRow.x + sleepRow.width, 0)
  // The longest one above the first row is not cut off by the pane
  const box = (await reason.boundingBox())!
  const pane = (await page.getByTestId('character-pane').boundingBox())!
  expect(box.y).toBeGreaterThan(pane.y + 8)
  expect(box.y + box.height).toBeLessThanOrEqual((await stat('sleep').boundingBox())!.y)
  // The scales of the rows with a change and without it are in line
  const scaleEnds = await page
    .getByTestId('character-stat')
    .evaluateAll((rows) => rows.map((row) => row.lastElementChild!.getBoundingClientRect().left))
  expect(new Set(scaleEnds).size).toBe(1)

  await reason.getByTestId('stat-reason-close').press('Enter')
  await expect(reason).toHaveCount(0)
  await expect(page.getByTestId('character-stats')).toBeFocused()
  await page.getByTestId('header-characters-link').click()
  await expect(page.getByTestId('table-screen')).toHaveCount(0)
  await page.getByTestId('header-table-link').click()
  await expect(stat('mental')).toHaveAttribute('data-delta', '-2')
  await expect(reason).toHaveCount(0)
})
