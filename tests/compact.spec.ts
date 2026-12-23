import type { Page } from '@playwright/test'
import { test, expect } from './fixtures.ts'
import { ANON, PLAYER, PhoneMock, party } from './phone-mock.ts'

// The player's view for a smartphone (docs/smartphone.md). The phone answers from memory, like in phone.spec.ts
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

test('Four tabs, no table, nothing wider than the screen', async ({ asPlayer: page }) => {
  const mock = new PhoneMock()
  mock.add(mock.thread(PLAYER, ANON), 'Очень длинное сообщение '.repeat(12))
  await openCompact(page, mock)
  await expect(page.getByTestId('table-screen')).toHaveCount(0)
  await expect(page.getByTestId('inner-header')).toHaveCount(0)

  for (const size of [PHONE, { width: 320, height: 568 }, { width: 844, height: 390 }]) {
    await page.setViewportSize(size)
    for (const id of ['messages', 'contacts', 'stats', 'roll']) {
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
    await page.getByTestId('logout-button').scrollIntoViewIfNeeded()
    await expect(page.getByTestId('logout-button')).toBeInViewport({ ratio: 1 })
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
  await expect.poll(() => page.evaluate(() => window.history.state?.compactChat ?? false)).toBe(false)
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
  await tab(page, 'contacts').click()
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
