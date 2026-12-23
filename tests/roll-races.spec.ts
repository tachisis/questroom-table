import type { Locator, Page } from '@playwright/test'
import { test, expect } from './fixtures.ts'
import { mockRealtime } from './realtime-mock.ts'
import { PLAYER_ID } from './test-profiles.ts'

// Rolls whose answers, events and re-reads come in an awkward order (docs/rolls.md)

const row = (id: string) => ({ id, created_at: new Date().toISOString() })
const roll = (id: string, profile_id: string, value = 7) => ({
  ...row(id),
  profile_id,
  value,
  label: null,
  stat_value: null,
})
const hiddenRoll = (id: string) => ({ ...row(id), value: 7, label: null })
const request = (id: string, profile_id: string) => ({ ...row(id), profile_id, label: 'Удача', stat: null })

const logRow = (page: Page, id: string) => page.locator(`[data-roll-id="${id}"]`)
const pressTwice = async (button: Locator) => {
  await button.click()
  await button.click()
}

// Answers wait until the test lets them go
function createGate() {
  let open = () => {}
  const opened = new Promise<void>((resolve) => (open = resolve))
  return { open, opened }
}

async function openTable(page: Page) {
  await page.goto('./#/table')
  await expect(page.getByTestId('roll-log')).toHaveAttribute('data-loaded', 'true')
}

async function leaveAndComeBack(page: Page) {
  await page.getByTestId('header-characters-link').click()
  await expect(page.getByTestId('table-screen')).toHaveCount(0)
  await page.getByTestId('header-table-link').click()
  await expect(page.getByTestId('roll-log')).toHaveAttribute('data-loaded', 'true')
}

test('A label chosen before a cancelled request does not go with the next roll', async ({ asPlayer: page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const realtime = await mockRealtime(page)
  let open = [] as object[]
  await page.route('**/rest/v1/roll_requests*', (route) => route.fulfill({ json: open }))
  await page.route('**/rest/v1/rolls*', (route) => route.fulfill({ json: [] }))
  let sent: Record<string, unknown> | undefined
  await page.route('**/rest/v1/rpc/record_roll', (route) => {
    sent = route.request().postDataJSON()
    return route.fulfill({ json: roll('r1', PLAYER_ID) })
  })
  await openTable(page)
  await page.getByTestId('roll-label-select').selectOption('stat:mental')

  open = [request('q1', PLAYER_ID)]
  await expect(async () => {
    realtime.insert('roll_requests', { id: 'q1' })
    await expect(page.getByTestId('roll-request')).toBeVisible({ timeout: 500 })
  }).toPass()
  open = []
  realtime.insert('roll_requests', { id: 'q1' })
  await expect(page.getByTestId('roll-label-select')).toHaveValue('')

  await page.getByTestId('roll-button').click()
  await expect.poll(() => sent).toBeTruthy()
  expect(sent?.p_label ?? null).toBeNull()
  expect(sent?.p_stat ?? null).toBeNull()
})

test('Two reveals at the same time leave the dice of others falling', async ({ asMaster: page }) => {
  const realtime = await mockRealtime(page)
  let rolls = [roll('r0', PLAYER_ID)]
  let hidden = [hiddenRoll('h1'), hiddenRoll('h2')]
  const gates: Record<string, ReturnType<typeof createGate>> = { h1: createGate(), h2: createGate() }
  await page.route('**/rest/v1/rolls*', (route) => route.fulfill({ json: rolls }))
  await page.route('**/rest/v1/hidden_rolls*', (route) => route.fulfill({ json: hidden }))
  await page.route('**/rest/v1/rpc/reveal_hidden_roll', async (route) => {
    const id: string = route.request().postDataJSON().p_id
    await gates[id].opened
    hidden = hidden.filter((item) => item.id !== id)
    const revealed = roll(id, 'master')
    rolls = [revealed, ...rolls]
    await route.fulfill({ json: revealed })
  })
  await openTable(page)
  await pressTwice(logRow(page, 'h1').getByTestId('roll-reveal'))
  await pressTwice(logRow(page, 'h2').getByTestId('roll-reveal'))
  for (const id of ['h1', 'h2']) {
    gates[id].open()
    await expect(logRow(page, id)).toHaveAttribute('data-hidden', 'false')
    // The master has seen this die: the event about it drops nothing
    realtime.insert('rolls', { id })
  }
  const die = page.getByTestId('die-layer')
  await expect(die).toHaveCount(0)

  rolls = [roll('r1', PLAYER_ID, 12), ...rolls]
  realtime.insert('rolls', { id: 'r1' })
  await expect(die).toHaveAttribute('data-own', 'false')
  await expect(die).toHaveAttribute('data-die-value', '12', { timeout: 20_000 })
})

test('The own die does not fall again after leaving the table before the answer', async ({ asPlayer: page }) => {
  // Without the fall the value is sent at once; the motion comes back before the table opens again
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const realtime = await mockRealtime(page)
  let rolls = [] as object[]
  const answer = createGate()
  let isSent = false
  await page.route('**/rest/v1/rolls*', (route) => route.fulfill({ json: rolls }))
  await page.route('**/rest/v1/rpc/record_roll', async (route) => {
    isSent = true
    await answer.opened
    await route.fulfill({ json: roll('own', PLAYER_ID) })
  })
  await openTable(page)
  await page.getByTestId('roll-button').click()
  await expect.poll(() => isSent).toBe(true)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await leaveAndComeBack(page)

  rolls = [roll('own', PLAYER_ID)]
  let hasFallen = false
  // The event is repeated until the new channel is listening. While a die falls, its roll is not in the log
  await expect
    .poll(async () => {
      realtime.insert('rolls', { id: 'own' })
      hasFallen ||= (await page.getByTestId('die-layer').count()) > 0
      return logRow(page, 'own').count()
    })
    .toBe(1)
  expect(hasFallen).toBe(false)
  answer.open()
  await expect(logRow(page, 'own')).toHaveCount(1)
})

test('The own roll is sent before its die lands, and the log keeps the result until then', async ({
  asPlayer: page,
}) => {
  const realtime = await mockRealtime(page)
  let rolls = [roll('r0', PLAYER_ID, 3)]
  await page.route('**/rest/v1/rolls*', (route) => route.fulfill({ json: rolls }))
  await page.route('**/rest/v1/rpc/record_roll', (route) => {
    rolls = [roll('own', PLAYER_ID, route.request().postDataJSON().p_value), ...rolls]
    return route.fulfill({ json: rolls[0] })
  })
  await openTable(page)
  await expect(logRow(page, 'r0')).toBeVisible()
  const reread = page.waitForResponse((item) => rolls.length > 1 && item.url().includes('/rest/v1/rolls'))
  await page.getByTestId('roll-button').click()
  await reread
  // The event and the re-read bring the roll while its die is in the air
  realtime.insert('rolls', { id: 'own' })
  const die = page.getByTestId('die-layer')
  await expect(die).toHaveAttribute('data-own', 'true')
  await expect(die).not.toHaveAttribute('data-die-value')
  await expect(logRow(page, 'own')).toHaveCount(0)
  await expect(page.getByTestId('roll-result-value')).toHaveCount(0)

  await expect(die).toHaveAttribute('data-die-value', String(rolls[0].value), { timeout: 20_000 })
  await expect(logRow(page, 'own')).toBeVisible()
  await expect(page.getByTestId('roll-result-value')).toHaveText(String(rolls[0].value))
  await expect(die).toHaveCount(0)
})

test('A roll that was not saved takes its die away, and the request waits for another one', async ({
  asPlayer: page,
}) => {
  await mockRealtime(page)
  await page.route('**/rest/v1/rolls*', (route) => route.fulfill({ json: [] }))
  await page.route('**/rest/v1/roll_requests*', (route) => route.fulfill({ json: [request('q1', PLAYER_ID)] }))
  await page.route('**/rest/v1/rpc/record_roll', (route) => route.abort())
  await openTable(page)
  const sent = page.waitForRequest('**/rest/v1/rpc/record_roll')
  await page.getByTestId('roll-request').getByTestId('roll-request-roll').click()
  await sent
  await expect(page.getByTestId('table-error')).toBeVisible({ timeout: 20_000 })
  await expect(page.getByTestId('die-layer')).toHaveCount(0)
  await expect(page.getByTestId('roll-request')).toBeVisible()
  await expect(page.getByTestId('roll-button')).toBeEnabled()
})

test('A hidden roll that a re-read brings before its own answer stands in the log once', async ({ asMaster: page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  let hidden = [] as object[]
  const answer = createGate()
  await page.route('**/rest/v1/hidden_rolls*', async (route) => {
    if (route.request().method() === 'GET') return route.fulfill({ json: hidden })
    hidden = [hiddenRoll('h1')]
    await answer.opened
    return route.fulfill({ json: hidden[0] })
  })
  await openTable(page)
  await page.getByTestId('hidden-roll-button').click()
  await expect.poll(() => hidden.length).toBe(1)
  await leaveAndComeBack(page)
  await expect(logRow(page, 'h1')).toHaveCount(1)

  const answered = page.waitForResponse((response) => response.request().method() === 'POST')
  // The re-read after the answer
  const reread = page.waitForRequest((item) => item.method() === 'GET' && item.url().includes('/hidden_rolls'))
  answer.open()
  await answered
  await reread
  await expect(logRow(page, 'h1')).toHaveCount(1)
  expect(errors).toEqual([])
})

test('The request form closes by Esc at once and fits a low window with eight players', async ({ asMaster: page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  const ids = Array.from({ length: 8 }, (_, index) => `player-${index + 1}`)
  await page.route('**/rest/v1/profiles*', async (route) => {
    const response = await route.fetch()
    const profiles = await response.json()
    // The list of everyone; a single profile is the check of the session
    const master = Array.isArray(profiles) && profiles.length > 1 && profiles.find(({ id }) => id === 'master')
    if (!master) return route.fulfill({ response })
    const players = ids.map((id, index) => ({ ...master, id, name: `Игрок номер ${index + 1}`, position: index + 1 }))
    return route.fulfill({ json: [master, ...players] })
  })
  await page.route('**/rest/v1/roll_requests*', (route) =>
    route.fulfill({ json: ids.map((id) => request(`request-${id}`, id)) }),
  )
  await openTable(page)
  const form = page.getByTestId('roll-request-form')
  const opener = page.getByTestId('roll-request-open')
  await opener.click()
  await expect(form).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(form).toHaveCount(0)
  await expect(opener).toBeFocused()

  await opener.click()
  const recipients = form.getByTestId('roll-request-recipient')
  await expect(recipients).toHaveCount(ids.length + 1)
  const everyone = recipients.and(page.locator('[data-profile-id="all"]'))
  const selected = recipients.and(page.locator('[data-selected="true"]'))
  await expect(selected).toHaveCount(ids.length + 1)
  // Without one player it is not everyone any more; a press brings the player back
  await recipients.last().click()
  await expect(selected).toHaveCount(ids.length - 1)
  await everyone.click()
  await expect(selected).toHaveCount(ids.length + 1)
  await form.getByTestId('roll-label-select').selectOption('custom')
  await form.getByTestId('roll-label-text').fill('Своя подпись')
  // Playwright scrolls to what it touches: neither the pane nor the page may have moved
  const bottomOf = (id: string) => page.getByTestId(id).evaluate((node) => node.getBoundingClientRect().bottom)
  expect(await bottomOf('roll-request-close')).toBeLessThan(await bottomOf('rolls-pane'))
  const overflow = await page.getByTestId('rolls-pane').evaluate((node) => node.scrollHeight - node.clientHeight)
  expect(overflow).toBeLessThanOrEqual(0)
  expect(await page.evaluate(() => document.scrollingElement?.scrollTop)).toBe(0)
})

test('The request form closes without taking the focus from another field', async ({ asMaster: page }) => {
  const answer = createGate()
  await page.route('**/rest/v1/rpc/request_rolls', async (route) => {
    await answer.opened
    await route.fulfill({ status: 204 })
  })
  await openTable(page)
  await page.getByTestId('roll-request-open').click()
  const form = page.getByTestId('roll-request-form')
  await form.getByTestId('roll-label-select').selectOption('stat:mental')
  await form.getByTestId('roll-request-send').click()

  const reason = page.getByTestId('character-stat-reason')
  await reason.click()
  answer.open()
  await expect(form).toHaveCount(0)
  await expect(reason).toBeFocused()
})
