import { formatRollLabel, formatRollTime, groupByDay } from '../src/lib/features/table/format.ts'
import { test, expect } from './fixtures.ts'
import { mockRealtime } from './realtime-mock.ts'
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
    label: null,
    stat_value: null,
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

test('A stat in the log stands with its value, other labels are only words', () => {
  expect(formatRollLabel({ label: 'Менталка', stat_value: 6 })).toBe('Менталка 6')
  expect(formatRollLabel({ label: 'Удача', stat_value: null })).toBe('Удача')
  expect(formatRollLabel({ label: null, stat_value: null })).toBe('')
})

test('A request takes the place of the label, and the roll closes it', async ({ asPlayer: page }) => {
  // Without the fall: the value is chosen at once
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const request = {
    id: 'q1',
    profile_id: PLAYER_ID,
    label: 'Менталка',
    stat: 'mental',
    created_at: new Date().toISOString(),
  }
  let open = [request]
  let rolls: object[] = []
  await page.route('**/rest/v1/roll_requests*', (route) => route.fulfill({ json: open }))
  await page.route('**/rest/v1/rolls*', (route) => route.fulfill({ json: rolls }))
  let sent: Record<string, unknown> = {}
  await page.route('**/rest/v1/rpc/record_roll', (route) => {
    sent = route.request().postDataJSON()
    const roll = {
      id: 'r1',
      profile_id: PLAYER_ID,
      value: sent.p_value,
      label: 'Менталка',
      stat_value: 6,
      created_at: new Date().toISOString(),
    }
    open = []
    rolls = [roll]
    return route.fulfill({ json: roll })
  })
  await page.goto('./#/table')
  await expect(page.getByTestId('roll-request')).toBeVisible()
  await expect(page.getByTestId('roll-label-select')).toHaveCount(0)
  // The master's tools
  await expect(page.getByTestId('hidden-roll-button')).toHaveCount(0)
  await expect(page.getByTestId('roll-request-open')).toHaveCount(0)

  await page.getByTestId('roll-button').click()
  await expect(page.locator('[data-roll-id="r1"]').getByTestId('roll-log-label')).toHaveText('Менталка 6')
  expect(sent).toMatchObject({ p_request_id: 'q1', p_label: 'Менталка', p_stat: 'mental' })
  await expect(page.getByTestId('roll-request')).toHaveCount(0)
  await expect(page.getByTestId('roll-label-select')).toBeVisible()
})

test("Somebody else's die falls on the known number, and the log waits for it", async ({ asPlayer: page }) => {
  const roll = (id: string, value: number) => ({
    id,
    profile_id: 'master',
    value,
    label: 'Удача',
    stat_value: null,
    created_at: new Date().toISOString(),
  })
  const realtime = await mockRealtime(page)
  let rolls = [roll('r1', 5)]
  await page.route('**/rest/v1/rolls*', (route) => route.fulfill({ json: rolls }))
  await page.goto('./#/table')
  await expect(page.locator('[data-roll-id="r1"]')).toBeVisible()
  // The rolls of the first read do not fall
  const die = page.getByTestId('die-layer')
  await expect(die).toHaveCount(0)

  rolls = [roll('r2', 17), ...rolls]
  realtime.insert('rolls', { id: 'r2' })
  await expect(die).toHaveAttribute('data-own', 'false')
  await expect(page.locator('[data-roll-id="r2"]')).toHaveCount(0)
  await expect(page.getByTestId('roll-result-value')).toHaveText('5')
  // The own button does not wait for somebody else's die
  await expect(page.getByTestId('roll-button')).toBeEnabled()

  // A second roll while the die is falling gets no die here. Its roller still sees theirs in the air: the log waits
  rolls = [roll('r3', 9), ...rolls]
  const reread = page.waitForResponse('**/rest/v1/rolls*')
  realtime.insert('rolls', { id: 'r3' })
  await reread
  await page.waitForTimeout(1000)
  await expect(page.locator('[data-roll-id="r3"]')).toHaveCount(0)

  await expect(die).toHaveAttribute('data-die-value', '17', { timeout: 20_000 })
  await expect(page.locator('[data-roll-id="r2"]')).toBeVisible()
  await expect(die).toHaveCount(0)
  await expect(page.locator('[data-roll-id="r3"]')).toBeVisible()
})

test("The master's request does not cover somebody else's die", async ({ asPlayer: page }) => {
  const created_at = new Date().toISOString()
  const realtime = await mockRealtime(page)
  let rolls: object[] = []
  await page.route('**/rest/v1/rolls*', (route) => route.fulfill({ json: rolls }))
  await page.route('**/rest/v1/roll_requests*', (route) =>
    route.fulfill({ json: [{ id: 'q1', profile_id: PLAYER_ID, label: 'Прыжок', stat: null, created_at }] }),
  )
  await page.goto('./#/table')
  const card = page.getByTestId('roll-request')
  await expect(card).toHaveAttribute('data-folded', 'false')
  await expect(page.getByTestId('roll-log')).toHaveAttribute('data-loaded', 'true')

  rolls = [{ id: 'r1', profile_id: 'master', value: 17, label: null, stat_value: null, created_at }]
  realtime.insert('rolls', { id: 'r1' })
  const die = page.getByTestId('die-layer')
  await expect(die).toBeVisible()
  await expect(card).toHaveAttribute('data-folded', 'true')
  await expect(page.getByTestId('roll-request-roll')).toBeInViewport({ ratio: 1 })
  // A die lies in the lower two thirds of the scene
  const scene = (await die.boundingBox())!
  const row = (await card.boundingBox())!
  expect(row.y + row.height - scene.y).toBeLessThan(scene.height / 3)

  await expect(die).toHaveCount(0, { timeout: 20_000 })
  await expect(card).toHaveAttribute('data-folded', 'false')
})

test('With reduced motion the result of somebody else waits for their die, old rolls do not', async ({
  asPlayer: page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  // One moment for all: a roll a millisecond older than the announced one would count as an old one
  const now = Date.now()
  const roll = (id: string, daysAgo: number) => ({
    id,
    profile_id: 'master',
    value: 9,
    label: null,
    stat_value: null,
    created_at: new Date(now - daysAgo * 86_400_000).toISOString(),
  })
  const realtime = await mockRealtime(page)
  let rolls = [roll('old', 1)]
  await page.route('**/rest/v1/rolls*', (route) => route.fulfill({ json: rolls }))
  await page.goto('./#/table')
  await expect(page.locator('[data-roll-id="old"]')).toBeVisible()

  // The re-read for the first one brings the second one too, ahead of its own event
  rolls = [roll('r2', 0), roll('r1', 0), ...rolls]
  const reread = page.waitForResponse('**/rest/v1/rolls*')
  realtime.insert('rolls', { id: 'r1' })
  await reread
  await page.waitForTimeout(1000)
  await expect(page.locator('[data-roll-id="r1"]')).toHaveCount(0)
  await expect(page.locator('[data-roll-id="r2"]')).toHaveCount(0)
  await expect(page.locator('[data-roll-id="r1"]')).toBeVisible()
  await expect(page.locator('[data-roll-id="r2"]')).toBeVisible()
})
