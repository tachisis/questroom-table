import { SOURCE_URL } from '../src/game/game.ts'
import type { Page } from '@playwright/test'
import { test, expect } from './fixtures.ts'
import { ANON, NPC, PLAYER, PhoneMock, party } from './phone-mock.ts'
import { mockRealtime } from './realtime-mock.ts'
import { PLAYER_ID } from './test-profiles.ts'

// The player's view for a smartphone (docs/smartphone.md). The phone answers from memory, like in phone.spec.ts
const TABLET = { width: 1280, height: 800 }
const PHONE = { width: 390, height: 844 }
const view = (page: Page) => page.getByTestId('compact-player')
const tab = (page: Page, id: string) => page.getByTestId(`compact-tab-${id}`)
const thread = (page: Page, peer: string) => page.locator(`[data-testid="phone-thread"][data-peer="${peer}"]`)

async function openCompact(page: Page, mock: PhoneMock) {
  await page.setViewportSize(PHONE)
  await mock.install(page)
  await page.goto('./#/table')
  await expect(view(page)).toHaveAttribute('data-tab', 'messages')
}

test('Five tabs, no table, nothing wider than the screen', async ({ asPlayer: page }) => {
  const mock = new PhoneMock()
  mock.add(mock.thread(PLAYER, ANON), 'Очень длинное сообщение '.repeat(12))
  await openCompact(page, mock)
  await expect(page.getByTestId('table-screen')).toHaveCount(0)
  await expect(page.getByTestId('inner-header')).toHaveCount(0)

  for (const size of [PHONE, { width: 320, height: 568 }, { width: 844, height: 390 }]) {
    await page.setViewportSize(size)
    for (const id of ['messages', 'stats', 'handouts', 'more', 'roll']) {
      await tab(page, id).click()
      await expect(view(page)).toHaveAttribute('data-tab', id)
      await expect(tab(page, id)).toBeInViewport({ ratio: 1 })
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width)
    }
    await expect(page.getByTestId('roll-button')).toBeInViewport({ ratio: 1 })
    await tab(page, 'stats').click()
    await expect(page.getByTestId('character-stat')).toHaveCount(4)
    // Notes stay on the table: the smartphone would overwrite the text of the other device
    await expect(page.getByTestId('character-notes')).toHaveCount(0)
    await tab(page, 'more').click()
    await expect(page.getByTestId('compact-section-characters')).toBeInViewport({ ratio: 1 })
    await page.getByTestId('logout-button').scrollIntoViewIfNeeded()
    await expect(page.getByTestId('logout-button')).toBeInViewport({ ratio: 1 })
    await page.getByTestId('compact-source').scrollIntoViewIfNeeded()
    await expect(page.getByTestId('compact-source')).toBeInViewport({ ratio: 1 })
    await expect(page.getByTestId('compact-source')).toHaveAttribute('href', SOURCE_URL)
  }
})

test('A new message is counted on the tab, the chat takes the whole screen, «Back» returns to the list', async ({
  asPlayer: page,
}) => {
  const mock = new PhoneMock()
  const anon = mock.thread(PLAYER, ANON)
  mock.add(anon, 'Раз', { unread: false })
  await openCompact(page, mock)
  await tab(page, 'stats').click()

  mock.add(anon, 'Не оборачивайся')
  mock.signal()
  await expect(page.getByTestId('compact-tab-messages-count')).toHaveText('1')
  // The counter replaces the card in the corner
  await expect(page.getByTestId('phone-notification')).toHaveCount(0)

  await tab(page, 'messages').click()
  await thread(page, 'anon').click()
  await expect(tab(page, 'messages')).toHaveCount(0)
  await expect.poll(() => anon.unread.size).toBe(0)
  await page.getByTestId('phone-input').fill('Кто это?')
  await page.getByTestId('phone-send').click()
  await expect(page.locator('[data-testid="message-bubble"][data-side="outgoing"]')).toBeInViewport({ ratio: 1 })
  expect(mock.sent[0].body).toBe('Кто это?')

  await page.goBack()
  await expect(thread(page, 'anon')).toBeVisible()
  await expect(view(page)).toHaveAttribute('data-tab', 'messages')
  await expect(page.getByTestId('compact-tab-messages-count')).toHaveCount(0)

  // The arrow does the same and leaves no extra step in the history
  await thread(page, 'anon').click()
  await page.getByTestId('phone-back').click()
  await expect(thread(page, 'anon')).toBeVisible()
  await expect.poll(() => page.evaluate(() => window.history.state?.compactDepth ?? 0)).toBe(0)
})

test('The keyboard leaves the newest message and the field in sight', async ({ asPlayer: page }) => {
  const mock = new PhoneMock()
  const anon = mock.thread(PLAYER, ANON)
  for (let index = 0; index < 30; index += 1) mock.add(anon, `Сообщение ${index}`, { unread: false })
  await openCompact(page, mock)
  await thread(page, 'anon').click()
  const newest = page.getByTestId('message-bubble').last()
  await expect(newest).toBeInViewport({ ratio: 1 })

  await page.setViewportSize({ width: PHONE.width, height: 420 })
  await expect(page.getByTestId('phone-input')).toBeInViewport({ ratio: 1 })
  await expect(newest).toBeInViewport({ ratio: 1 })
})

test('A contact opens a conversation', async ({ asPlayer: page }) => {
  const mock = new PhoneMock()
  mock.contacts = [party('npc', 'contact:1', 'Имя NPC')]
  await openCompact(page, mock)
  await page.getByTestId('compact-phone-contacts').click()
  await expect(view(page)).toHaveAttribute('data-tab', 'contacts')
  await page.locator('[data-testid="phone-contact"][data-contact="contact:1"]').click()
  await page.getByTestId('phone-input').fill('Привет')
  await page.getByTestId('phone-send').click()
  await expect.poll(() => mock.sent.length).toBe(1)
})

test('A larger window opens the table, a smaller one returns the view with the draft', async ({ asPlayer: page }) => {
  const mock = new PhoneMock()
  mock.add(mock.thread(PLAYER, ANON), 'Раз', { unread: false })
  await openCompact(page, mock)
  await thread(page, 'anon').click()
  await page.getByTestId('phone-input').fill('Недописанное')

  await page.setViewportSize({ width: 1280, height: 800 })
  await expect(page.getByTestId('table-screen')).toBeVisible()
  await expect(page.getByTestId('phone-dialog')).toHaveCount(0)

  await page.setViewportSize(PHONE)
  await thread(page, 'anon').click()
  await expect(page.getByTestId('phone-input')).toHaveValue('Недописанное')
})

test('«Нет связи с сервером» covers the view and fits the screen', async ({ asPlayer: page }) => {
  await page.setViewportSize(PHONE)
  await page.route('**/auth/v1/user*', (route) => route.abort())
  await page.goto('./#/table')
  const overlay = page.getByTestId('connection-overlay')
  await expect(overlay).toBeVisible()
  const panel = (await overlay.locator('> *').boundingBox())!
  expect(panel.x).toBeGreaterThanOrEqual(0)
  expect(panel.x + panel.width).toBeLessThanOrEqual(PHONE.width)
})

test('«Персонажи» open from «Ещё»: the dossier takes the screen, «Back» returns to the list', async ({
  asPlayer: page,
}) => {
  const mock = new PhoneMock()
  await openCompact(page, mock)
  await tab(page, 'more').click()
  await page.getByTestId('compact-section-characters').click()
  await expect(page.getByTestId('inner-header')).toHaveCount(0)

  const card = page.locator(`[data-testid="character-card"]`).first()
  await expect(card).toBeInViewport()
  for (const size of [PHONE, { width: 320, height: 568 }, { width: 844, height: 390 }]) {
    await page.setViewportSize(size)
    await card.click()
    await expect(page.getByTestId('character-dossier')).toBeInViewport()
    // The bar gives its place to what is open
    await expect(tab(page, 'more')).toHaveCount(0)
    const box = (await page.getByTestId('character-close').boundingBox())!
    expect(box.x + box.width).toBeLessThanOrEqual(size.width)
    await page.goBack()
    await expect(page.getByTestId('character-dossier')).toHaveCount(0)
    await expect(tab(page, 'more')).toBeInViewport({ ratio: 1 })
  }

  // The close button leaves no extra step in the history, and «Back» then returns to «Ещё»
  await page.setViewportSize(PHONE)
  await card.click()
  await page.getByTestId('character-close').click()
  await expect.poll(() => page.evaluate(() => window.history.state?.compactDepth ?? 0)).toBe(0)
  await page.goBack()
  await expect(view(page)).toHaveAttribute('data-tab', 'more')

  // Another tab of the bar leads out of a section
  await page.getByTestId('compact-section-materials').click()
  await expect(page.getByTestId('materials-screen')).toBeVisible()
  await expect(page.getByTestId('materials-tab-handouts')).toHaveCount(0)
  await tab(page, 'stats').click()
  await expect(view(page)).toHaveAttribute('data-tab', 'stats')
  await expect(page.getByTestId('materials-screen')).toHaveCount(0)
})

test('A name typed letter by letter stays in the search, the only match waits for a tap', async ({
  asPlayer: page,
}) => {
  await openCompact(page, new PhoneMock())
  await tab(page, 'more').click()
  await page.getByTestId('compact-section-characters').click()
  const cards = page.getByTestId('character-card')
  const search = page.getByTestId('character-search')
  // Typing closes the filters: with the keyboard up they would leave no room for the cards
  await page.getByTestId('character-filters-toggle').click()
  await search.click()
  await expect(page.getByTestId('character-filters-toggle')).toHaveAttribute('aria-expanded', 'false')
  await search.pressSequentially('Персонаж 1 и ещё')
  await expect(search).toHaveValue('Персонаж 1 и ещё')
  await expect(search).toBeFocused()
  await search.fill('Персонаж 1')
  await expect(cards).toHaveCount(1)
  await expect(page.getByTestId('character-dossier')).toHaveCount(0)
})

test('The table does not load under the tabs after a section', async ({ asPlayer: page }) => {
  await openCompact(page, new PhoneMock())
  await tab(page, 'more').click()
  await page.getByTestId('compact-section-characters').click()
  await expect(page.getByTestId('character-catalog')).toBeVisible()
  await tab(page, 'stats').click()
  await expect(view(page)).toHaveAttribute('data-tab', 'stats')
  await expect(page.getByTestId('table-screen')).toHaveCount(0)
})

// A tablet turned from landscape to portrait and back: the section stays under the view
const table = (page: Page) => page.getByTestId('table-screen')

test('A roll label typed on the table goes to the view and back, open rules do not block it', async ({
  asPlayer: page,
}) => {
  await page.goto('./#/table')
  await table(page).getByTestId('roll-label-select').selectOption('custom')
  await table(page).getByTestId('roll-label-text').fill('прыжок')
  await table(page).getByTestId('rules-button').click()
  await expect(page.getByTestId('rules-dialog')).toBeVisible()

  await page.setViewportSize(PHONE)
  await expect(page.getByTestId('rules-dialog')).toHaveCount(0)
  await tab(page, 'roll').click()
  await expect(view(page).getByTestId('roll-label-text')).toHaveValue('прыжок')
  await view(page).getByTestId('roll-label-text').fill('прыжок через забор')

  await page.setViewportSize(TABLET)
  await expect(table(page).getByTestId('roll-label-text')).toHaveValue('прыжок через забор')
})

test('A section stays the same one when the window changes its size', async ({ asPlayer: page }) => {
  await page.goto('./#/characters')
  const search = page.getByTestId('character-search')
  await search.fill('а')
  await page.setViewportSize(PHONE)
  await expect(view(page)).toHaveCount(0)
  await expect(search).toHaveValue('а')
  await page.setViewportSize(TABLET)
  await expect(page.getByTestId('inner-header')).toBeVisible()
  await expect(search).toHaveValue('а')
})

test('A die in the air survives a change of the window and is recorded once', async ({ asPlayer: page }) => {
  await mockRealtime(page)
  let sent = 0
  let answer = () => {}
  const answered = new Promise<void>((resolve) => (answer = resolve))
  const saved = {
    id: 'r1',
    created_at: new Date().toISOString(),
    profile_id: PLAYER_ID,
    value: 7,
    label: null,
    stat_value: null,
  }
  const request = { id: 'q1', created_at: saved.created_at, profile_id: PLAYER_ID, label: 'Прыжок', stat: null }
  let recorded = false
  await page.route('**/rest/v1/rolls*', (route) => route.fulfill({ json: recorded ? [saved] : [] }))
  await page.route('**/rest/v1/roll_requests*', (route) => route.fulfill({ json: recorded ? [] : [request] }))
  await page.route('**/rest/v1/rpc/record_roll', async (route) => {
    sent += 1
    await answered
    recorded = true
    await route.fulfill({ json: saved })
  })
  await page.goto('./#/table')
  await expect(table(page).getByTestId('roll-log')).toHaveAttribute('data-loaded', 'true')
  await table(page).getByTestId('roll-button').click()
  await expect(table(page).getByTestId('die-layer')).toBeVisible()

  await page.setViewportSize(PHONE)
  await expect(table(page).getByTestId('die-layer')).toHaveCount(0)
  await tab(page, 'roll').click()
  await expect(view(page).getByTestId('die-layer')).toBeVisible()
  await expect.poll(() => sent, { timeout: 30_000 }).toBe(1)

  // The value is on its way: the table does not throw the same die again
  await page.setViewportSize(TABLET)
  await expect(page.getByTestId('die-layer')).toHaveCount(0)
  // And its request, still open, does not take a second roll
  await expect(table(page).getByTestId('roll-request')).toHaveCount(0)
  await expect(table(page).getByTestId('roll-button')).toBeDisabled()
  await page.setViewportSize(PHONE)
  await tab(page, 'roll').click()
  await expect(view(page).getByTestId('roll-button')).toBeDisabled()
  await page.setViewportSize(TABLET)
  answer()
  await expect(table(page).locator('[data-roll-id="r1"]')).toBeVisible()
  await expect(table(page).getByTestId('roll-button')).toBeEnabled()
  expect(sent).toBe(1)
})

test('A conversation opened right after leaving another one stays open', async ({ asPlayer: page }) => {
  const mock = new PhoneMock()
  mock.add(mock.thread(PLAYER, ANON), 'Раз', { unread: false })
  await openCompact(page, mock)
  await thread(page, 'anon').click()
  await expect(page.getByTestId('phone-input')).toBeVisible()

  // Both taps before the browser has gone back in its history
  await page.evaluate(async () => {
    const press = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)!.click()
    press('phone-back')
    await Promise.resolve()
    press('phone-thread')
  })
  await expect.poll(() => page.evaluate(() => window.history.state?.compactDepth ?? 0)).toBe(1)
  await expect(page.getByTestId('phone-input')).toBeVisible()
  await page.goBack()
  await expect(thread(page, 'anon')).toBeVisible()
  await expect(view(page)).toBeVisible()
})

test('A name typed for a contact survives a change of the window', async ({ asPlayer: page }) => {
  const mock = new PhoneMock()
  mock.add(mock.thread(PLAYER, party('unknown', 'contact:1', '', { number: '1234' })), 'Раз', { unread: false })
  await openCompact(page, mock)
  await thread(page, 'contact:1').click()
  await page.getByTestId('phone-contact-save-open').click()
  await page.getByTestId('phone-contact-name').fill(NPC.name)

  await page.setViewportSize(TABLET)
  await expect(view(page)).toHaveCount(0)
  await page.setViewportSize(PHONE)
  await thread(page, 'contact:1').click()
  await expect(page.getByTestId('phone-contact-name')).toHaveValue(NPC.name)
  await page.getByTestId('phone-contact-save').click()
  await expect(page.getByTestId('phone-contact-form')).toHaveCount(0)
})

test('A refused phone is asked again after a pause, not in a loop', async ({ asPlayer: page }) => {
  const mock = new PhoneMock()
  await openCompact(page, mock)
  let asked = 0
  await page.route('**/rest/v1/rpc/list_phone_threads', (route) => {
    asked += 1
    return route.fulfill({ status: 404, json: { code: 'PGRST202', message: 'Not found' } })
  })
  await page.getByTestId('compact-phone-contacts').click()
  await page.getByTestId('compact-phone-messages').click()
  await expect(page.getByTestId('phone-connection')).toBeVisible()
  await page.waitForTimeout(2000)
  expect(asked).toBeLessThan(5)
})

test('After a reload inside a conversation one «Back» leaves the next one', async ({ asPlayer: page }) => {
  const mock = new PhoneMock()
  mock.add(mock.thread(PLAYER, ANON), 'Раз', { unread: false })
  await openCompact(page, mock)
  const inChat = () => page.evaluate(() => window.history.state?.compactDepth === 1)
  await thread(page, 'anon').click()
  await expect.poll(inChat).toBe(true)
  await page.reload()
  await expect(thread(page, 'anon')).toBeVisible()
  await expect.poll(inChat).toBe(false)
  await thread(page, 'anon').click()
  await expect.poll(inChat).toBe(true)
  await page.goBack()
  await expect(thread(page, 'anon')).toBeVisible()
  expect(await inChat()).toBe(false)
})

test('The message field stays on a low screen under a request and an unknown sender', async ({ asPlayer: page }) => {
  const mock = new PhoneMock()
  mock.add(mock.thread(PLAYER, party('unknown', 'contact:1', '', { number: '1234' })), 'Раз', { unread: false })
  await page.route('**/rest/v1/roll_requests*', (route) =>
    route.fulfill({
      json: [{ id: 'q1', created_at: new Date().toISOString(), profile_id: PLAYER_ID, label: 'Прыжок', stat: null }],
    }),
  )
  await openCompact(page, mock)
  await thread(page, 'contact:1').click()
  await expect(page.getByTestId('compact-roll-request')).toBeVisible()
  await page.setViewportSize({ width: 640, height: 190 })
  // The layout follows the new size a moment later
  await expect
    .poll(async () => {
      const box = await page.getByTestId('phone-input').boundingBox()
      return box ? box.y + box.height : Infinity
    })
    .toBeLessThanOrEqual(190)
})

test('Seen stat changes are not counted again after a turn, a failed read is not a failed change', async ({
  asPlayer: page,
}) => {
  await mockRealtime(page)
  let offline = false
  const change = {
    id: 'c1',
    created_at: new Date().toISOString(),
    profile_id: PLAYER_ID,
    stat: 'sleep',
    old_value: 5,
    new_value: 4,
    reason: null,
  }
  await page.route('**/rest/v1/stat_changes*', (route) => (offline ? route.abort() : route.fulfill({ json: [change] })))
  await openCompact(page, new PhoneMock())
  const count = tab(page, 'stats').getByTestId('compact-tab-stats-count')
  await expect(count).toBeVisible()
  await tab(page, 'stats').click()
  await expect(count).toHaveCount(0)
  await page.setViewportSize(TABLET)
  await expect(view(page)).toHaveCount(0)
  await page.setViewportSize(PHONE)
  await expect(view(page)).toBeVisible()
  await page.waitForTimeout(500)
  await expect(count).toHaveCount(0)

  offline = true
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect(view(page).getByTestId('table-error')).toHaveText('Нет связи с сервером. Пробую ещё раз…')
})
