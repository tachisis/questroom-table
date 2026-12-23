import { formatRollTime, groupByDay } from '../src/lib/features/table/format.ts'
import { test, expect } from './fixtures.ts'
import { PLAYER_ID } from './test-profiles.ts'

const NOW = new Date(2026, 11, 22, 0, 30)
const at = (day: number, hours: number, minutes: number) => new Date(2026, 11, day, hours, minutes, 5).toISOString()

test('Rolls are grouped by calendar day, also right after midnight', () => {
  const rolls = [at(22, 0, 10), at(21, 23, 50), at(21, 20, 0), at(11, 21, 0)].map((created_at) => ({ created_at }))
  expect(groupByDay(rolls, NOW).map(({ day, items }) => [day, items.length])).toEqual([
    ['Сегодня', 1],
    ['Вчера', 2],
    ['11 декабря', 1],
  ])
  expect(groupByDay([], NOW)).toEqual([])
})

test('The time under the latest roll names the day unless it is today', () => {
  expect(formatRollTime(at(22, 0, 10), NOW)).toBe('00:10:05')
  expect(formatRollTime(at(21, 23, 50), NOW)).toBe('вчера')
  expect(formatRollTime(at(11, 21, 0), NOW)).toBe('11 дек')
})

test('Everyone sees the marks of 1 and 20 and the days in the log', async ({ asPlayer: page }) => {
  const today = new Date()
  // Calendar days, not 24 hours: a day is 25 hours long when the clocks go back
  const roll = (id: string, profile_id: string, value: number, daysAgo: number) => ({
    id,
    profile_id,
    value,
    created_at: new Date(today.getFullYear(), today.getMonth(), today.getDate() - daysAgo, 12).toISOString(),
  })
  const rolls = [roll('r1', 'master', 20, 0), roll('r2', PLAYER_ID, 7, 1), roll('r3', PLAYER_ID, 1, 3)]
  await page.route('**/rest/v1/rolls*', (route) => route.fulfill({ json: rolls }))
  await page.goto('./#/table')

  await expect(page.getByTestId('roll-result')).toHaveAttribute('data-mark', 'success')
  await expect(page.getByTestId('roll-log-day')).toHaveCount(3)
  const value = (id: string) => page.locator(`[data-roll-id="${id}"]`).getByTestId('roll-log-value')
  await expect(value('r1')).toHaveAttribute('data-mark', 'success')
  await expect(value('r2')).not.toHaveAttribute('data-mark')
  await expect(value('r3')).toHaveAttribute('data-mark', 'failure')
})
