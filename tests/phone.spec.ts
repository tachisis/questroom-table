import type { Page } from '@playwright/test'
import { formatNewMessages } from '../src/lib/features/phone/phone-format.ts'
import { isLaterMessage } from '../src/lib/repositories/phone.ts'
import { test, expect } from './fixtures.ts'
import { ANON, PLAYER, OTHER_PLAYER, NPC, PhoneMock, mockActiveScene, party } from './phone-mock.ts'
import { ALL_PLAYER_IDS, OTHER_PLAYER_ID, PLAYER_ID, PLAYER_NAME, PLAYER_PASSWORD } from './test-profiles.ts'

const phone = (page: Page) => page.getByTestId('phone-dialog')
const bubble = (page: Page, id: string) => page.locator(`[data-testid="message-bubble"][data-message-id="${id}"]`)
const thread = (page: Page, peer: string) => page.locator(`[data-testid="phone-thread"][data-peer="${peer}"]`)
const contact = (page: Page, key: string) => page.locator(`[data-testid="phone-contact"][data-contact="${key}"]`)

async function openOwnPhone(page: Page) {
  await page.getByTestId('character-phone-open').click()
  await expect(phone(page)).toHaveAttribute('data-screen', 'messages')
}

async function openMasterPhone(page: Page) {
  await page.getByTestId('master-phone-open').click()
  await expect(phone(page)).toHaveAttribute('data-owner', 'master')
}

test('Messages are ordered as on the server: microseconds, then id', () => {
  const at = (time: string, id = 'a') => ({ id, created_at: `2026-12-22T14:00:00${time}+00:00` })
  expect(isLaterMessage(at('.123457'), at('.123456'))).toBe(true)
  expect(isLaterMessage(at('.123456'), at('.123457'))).toBe(false)
  // Postgres trims trailing zeros
  expect(isLaterMessage(at('.1235'), at('.123499'))).toBe(true)
  expect(isLaterMessage(at('.000001'), at(''))).toBe(true)
  expect(isLaterMessage(at('.5', 'b'), at('.5', 'a'))).toBe(true)
  expect(isLaterMessage(at('.5'), at('.5'))).toBe(false)
  // The time zone does not matter
  expect(isLaterMessage(at('.5'), { id: 'a', created_at: '2026-12-22T15:00:00.4+01:00' })).toBe(true)
})

test('A player gets a message in another section, opens it from the notification and answers', async ({
  asPlayer: page,
}) => {
  const mock = new PhoneMock()
  const anon = mock.thread(PLAYER, ANON)
  await mock.install(page)
  await page.goto('./#/characters')
  await expect(page.getByTestId('phone-notification')).toHaveCount(0)

  const id = mock.add(anon, 'Не оборачивайся')
  // The channel may still be connecting: the re-read on SUBSCRIBED covers that
  mock.signal()
  const notification = page.getByTestId('phone-notification')
  await expect(notification).toHaveAttribute('data-count', '1')
  await expect(page.getByTestId('phone-notification-announcement')).not.toBeEmpty()

  await page.getByTestId('phone-notification-open').click()
  await expect(phone(page)).toHaveAttribute('data-screen', 'chat')
  await expect(bubble(page, id)).toHaveAttribute('data-side', 'incoming')
  await expect.poll(() => anon.unread.size).toBe(0)

  await page.getByTestId('phone-input').fill('Кто это?')
  await page.getByTestId('phone-input').press('Enter')
  await expect(page.locator('[data-testid="message-bubble"][data-side="outgoing"]')).toHaveAttribute(
    'data-status',
    'sent',
  )
  await expect(page.getByTestId('phone-input')).toHaveValue('')
  expect(mock.sent).toMatchObject([{ self: PLAYER.key, recipients: [{ to: 'anon' }], body: 'Кто это?' }])

  await page.keyboard.press('Escape')
  await expect(phone(page)).toHaveCount(0)
  await expect(notification).toHaveCount(0)
  await expect(page).toHaveURL(/#\/characters/)
})

test('The cross hides the notification but not the counter, and the next message brings it back', async ({
  asPlayer: page,
}) => {
  const mock = new PhoneMock()
  const anon = mock.thread(PLAYER, ANON)
  mock.add(anon, 'Раз')
  await mock.install(page)
  await page.goto('./#/table')
  await expect(page.getByTestId('character-phone-count')).toHaveAttribute('data-count', '1')
  await page.getByTestId('phone-notification-hide').click()
  await expect(page.getByTestId('phone-notification')).toHaveCount(0)
  await expect(page.getByTestId('character-phone-count')).toHaveAttribute('data-count', '1')

  mock.add(anon, 'Два')
  mock.signal()
  await expect(page.getByTestId('phone-notification')).toHaveAttribute('data-count', '2')
})

test('Two unknown senders are two conversations; the counter at «back» grows, a deleted message disappears', async ({
  asPlayer: page,
}) => {
  const mock = new PhoneMock()
  const first = mock.thread(PLAYER, party('unknown', 'contact:a', '', { number: '4821' }))
  const second = mock.thread(PLAYER, party('unknown', 'contact:b', '', { number: '1177' }))
  mock.add(first, 'Беги')
  const deletedId = mock.add(first, 'Ошибка мастера')
  mock.add(second, 'Стой')
  await mock.install(page)
  await page.goto('./#/table')
  await openOwnPhone(page)
  await expect(page.locator('[data-testid="phone-thread"][data-kind="unknown"]')).toHaveCount(2)

  await thread(page, 'contact:a').click()
  await expect(bubble(page, deletedId)).toBeVisible()
  await expect(page.getByTestId('phone-back-count')).toHaveAttribute('data-count', '1')
  mock.add(second, 'Стой, говорю')
  mock.signal()
  await expect(page.getByTestId('phone-back-count')).toHaveAttribute('data-count', '2')

  first.messages = first.messages.filter((message) => message.id !== deletedId)
  mock.signal()
  await expect(bubble(page, deletedId)).toHaveCount(0)
  await expect(page.getByTestId('message-bubble')).toHaveCount(1)

  // The master put the sender into the book: the name replaces the number
  first.peer = party('npc', 'contact:a', NPC.name)
  mock.signal()
  await expect(page.getByTestId('phone-chat-title')).toHaveText(NPC.name)
})

test('A player saves an unknown number under a name of their own, renames it and removes it', async ({
  asPlayer: page,
}) => {
  const mock = new PhoneMock()
  mock.contacts = [OTHER_PLAYER, ANON]
  const unknown = mock.thread(PLAYER, party('unknown', 'contact:a', '', { number: '4821' }))
  mock.add(unknown, 'Беги', { unread: false })
  await mock.install(page)
  await page.goto('./#/table')
  await openOwnPhone(page)
  await page.getByTestId('phone-tab-contacts').click()
  // The anonym is always there
  await expect(contact(page, 'anon')).toBeVisible()
  await expect(contact(page, 'contact:a')).toHaveCount(0)

  await page.getByTestId('phone-tab-messages').click()
  await thread(page, 'contact:a').click()
  const title = page.getByTestId('phone-chat-title')
  const name = page.getByTestId('phone-contact-name')
  const unnamed = await title.textContent()
  await page.getByTestId('phone-contact-save-open').click()
  await expect(name).toBeFocused()
  await expect(page.getByTestId('phone-contact-save')).toBeDisabled()
  // Esc closes the form, not the phone
  await name.press('Escape')
  await expect(page.getByTestId('phone-contact-form')).toHaveCount(0)
  await expect(page.getByTestId('phone-input')).toBeFocused()

  await page.getByTestId('phone-contact-save-open').click()
  await name.fill('  Голос из будки ')
  await name.press('Enter')
  await expect(title).toHaveText('Голос из будки')
  await expect(page.getByTestId('phone-contact-save-open')).toHaveCount(0)

  await page.getByTestId('phone-back').click()
  await page.getByTestId('phone-tab-contacts').click()
  await contact(page, 'contact:a').click()
  await page.getByTestId('phone-contact-edit').click()
  await expect(name).toHaveValue('Голос из будки')
  await name.fill('Бродяга')
  await page.getByTestId('phone-contact-save').click()
  await expect(title).toHaveText('Бродяга')

  await page.getByTestId('phone-contact-edit').click()
  await page.getByTestId('phone-contact-forget').click()
  await expect(page.getByTestId('phone-contact-forget')).toHaveAttribute('data-confirm', 'true')
  await page.getByTestId('phone-contact-forget').click()
  await expect(title).toHaveText(unnamed!)
  await expect(page.getByTestId('phone-contact-save-open')).toBeVisible()
})

test('«Нет связи» of a conversation does not stay on the list, which is read again', async ({ asPlayer: page }) => {
  const mock = new PhoneMock()
  const anon = mock.thread(PLAYER, ANON)
  mock.add(anon, 'Раз', { unread: false })
  await mock.install(page)
  await page.route('**/rest/v1/rpc/list_phone_messages', (route) => route.abort())
  await page.goto('./#/table')
  await openOwnPhone(page)
  await thread(page, 'anon').click()
  await expect(page.getByTestId('phone-connection')).toBeVisible()

  // No signal about this one: only going back reads it
  mock.add(anon, 'Два')
  await page.getByTestId('phone-back').click()
  await expect(thread(page, 'anon').getByTestId('phone-row-count')).toHaveAttribute('data-count', '1')
  await expect(page.getByTestId('phone-connection')).toHaveCount(0)
})

test('A message deleted above does not move what the reader looks at', async ({ asPlayer: page }) => {
  const mock = new PhoneMock()
  const anon = mock.thread(PLAYER, ANON)
  for (let index = 0; index < 40; index += 1) mock.add(anon, `Сообщение ${index}`, { unread: false })
  await mock.install(page)
  await page.goto('./#/table')
  await openOwnPhone(page)
  await thread(page, 'anon').click()
  await expect(page.getByTestId('message-bubble')).toHaveCount(40)
  // In the page: the phone may still be moving in, so measure inside the feed
  const place = (id: string) =>
    page.getByTestId('phone-feed').evaluate((feed, messageId) => {
      const element = feed.querySelector<HTMLElement>(`[data-message-id="${messageId}"]`)!
      return element.offsetTop - feed.scrollTop
    }, id)
  const watched = anon.messages[20].id
  await page.getByTestId('phone-feed').evaluate(
    (feed, id) =>
      new Promise((resolve) => {
        feed.addEventListener('scroll', () => resolve(null), { once: true })
        feed.querySelector(`[data-message-id="${id}"]`)!.scrollIntoView({ block: 'center' })
      }),
    watched,
  )
  const before = await place(watched)
  const [deleted] = anon.messages.splice(5, 1)
  mock.signal()
  await expect(bubble(page, deleted.id)).toHaveCount(0)
  expect(Math.abs((await place(watched)) - before)).toBeLessThan(2)
})

test('A failed message keeps its text, and «Повторить» after a lost answer makes no duplicate', async ({
  asPlayer: page,
}) => {
  const mock = new PhoneMock()
  mock.contacts = [OTHER_PLAYER]
  await mock.install(page)
  await page.goto('./#/table')
  await openOwnPhone(page)
  await page.getByTestId('phone-tab-contacts').click()
  await contact(page, OTHER_PLAYER.key).click()
  await expect(page.getByTestId('phone-feed')).toHaveAttribute('data-loaded', 'true')

  mock.loseSend = 'after'
  await page.getByTestId('phone-input').fill('Ты где?')
  await page.getByTestId('phone-send').click()
  await expect(page.locator('[data-testid="message-bubble"][data-status="failed"]')).toHaveCount(1)
  mock.loseSend = null
  await page.getByTestId('message-retry').click()
  await expect(page.locator('[data-testid="message-bubble"][data-status="sent"]')).toHaveCount(1)
  await expect(page.getByTestId('message-bubble')).toHaveCount(1)
  expect(new Set(mock.sent.map((item) => item.recipients[0].id)).size).toBe(1)
})

test('Shift+Enter breaks the line, the field grows with the text, Enter sends it as it is', async ({
  asPlayer: page,
}) => {
  const mock = new PhoneMock()
  const anon = mock.thread(PLAYER, ANON)
  for (let index = 0; index < 30; index += 1) mock.add(anon, `Сообщение ${index}`, { unread: false })
  await mock.install(page)
  await page.goto('./#/table')
  await openOwnPhone(page)
  await thread(page, 'anon').click()
  const input = page.getByTestId('phone-input')
  const height = () => input.evaluate((element) => (element as HTMLElement).offsetHeight)
  await expect(input).toBeFocused()
  expect(await height()).toBe(44)

  await page.keyboard.type('Раз')
  await page.keyboard.press('Shift+Enter')
  await page.keyboard.type('Два')
  await expect(input).toHaveValue('Раз\nДва')
  await expect.poll(height).toBe(64)
  expect(mock.sent).toHaveLength(0)
  // The newest message stays above the taller field
  await expect(bubble(page, anon.messages.at(-1)!.id)).toBeInViewport({ ratio: 1 })

  // Five lines at most, then the text scrolls inside
  for (let line = 0; line < 6; line += 1) await page.keyboard.press('Shift+Enter')
  await page.keyboard.type('Три')
  await expect.poll(height).toBe(124)

  await page.keyboard.press('Enter')
  await expect(input).toHaveValue('')
  await expect.poll(height).toBe(44)
  expect(mock.sent[0].body).toBe(`Раз\nДва${'\n'.repeat(6)}Три`)
  const sent = page.locator('[data-testid="message-bubble"][data-side="outgoing"]')
  // Eight lines of 20 px
  expect(await sent.locator('p').evaluate((element) => (element as HTMLElement).offsetHeight)).toBeGreaterThan(8 * 18)
})

test('A draft survives closing the phone and a small window', async ({ asPlayer: page }) => {
  const mock = new PhoneMock()
  mock.add(mock.thread(PLAYER, ANON), 'Раз', { unread: false })
  await mock.install(page)
  await page.goto('./#/table')
  await openOwnPhone(page)
  await thread(page, 'anon').click()
  await page.getByTestId('phone-input').fill('Недописанное')
  await page.setViewportSize({ width: 1000, height: 700 })
  await expect(phone(page)).toHaveCount(0)
  await page.setViewportSize({ width: 1280, height: 720 })
  await openOwnPhone(page)
  await thread(page, 'anon').click()
  await expect(page.getByTestId('phone-input')).toHaveValue('Недописанное')

  // At the smallest window the whole phone fits, with its close button. Wait for the entrance to end first
  await phone(page).evaluate((element) =>
    Promise.all(element.getAnimations({ subtree: true }).map((animation) => animation.finished)),
  )
  for (const id of ['phone-close', 'phone-send', 'phone-back']) {
    await expect(page.getByTestId(id)).toBeInViewport({ ratio: 1 })
  }
  await page.getByTestId('phone-close').click()
  await expect(phone(page)).toHaveCount(0)
  await expect(page.getByTestId('character-phone-open')).toBeFocused()
})

test('Older messages load on scroll and keep the place in the feed', async ({ asPlayer: page }) => {
  const mock = new PhoneMock()
  const anon = mock.thread(PLAYER, ANON)
  for (let index = 0; index < 120; index += 1) mock.add(anon, `Сообщение ${index}`, { unread: false })
  await mock.install(page)
  await page.goto('./#/table')
  await openOwnPhone(page)
  await thread(page, 'anon').click()
  await expect(page.getByTestId('message-bubble')).toHaveCount(50)
  const firstShown = bubble(page, anon.messages[70].id)
  await page.getByTestId('phone-feed').evaluate((feed) => (feed.scrollTop = 0))
  await expect(page.getByTestId('message-bubble')).toHaveCount(100)
  await expect(firstShown).toBeInViewport()

  // A new message does not pull the reader down
  const id = mock.add(anon, 'Новое')
  mock.signal()
  await expect(bubble(page, id)).toHaveCount(1)
  await expect(bubble(page, id)).not.toBeInViewport()
  await page.getByTestId('phone-new-messages').click()
  await expect(bubble(page, id)).toBeInViewport()

  // A deleted last message is not a new one, and a new one deleted before it was seen leaves no button
  const newButton = page.getByTestId('phone-new-messages')
  await page.getByTestId('phone-feed').evaluate(
    (feed) =>
      new Promise((resolve) => {
        feed.addEventListener('scroll', () => resolve(null), { once: true })
        feed.scrollTop = feed.scrollHeight / 2
      }),
  )
  anon.messages = anon.messages.filter((message) => message.id !== id)
  mock.signal()
  await expect(bubble(page, id)).toHaveCount(0)
  await expect(newButton).toHaveCount(0)
  const unseenId = mock.add(anon, 'Ошибка')
  mock.signal()
  await expect(newButton).toBeVisible()
  anon.messages = anon.messages.filter((message) => message.id !== unseenId)
  mock.signal()
  await expect(bubble(page, unseenId)).toHaveCount(0)
  await expect(newButton).toHaveCount(0)
})

test('The master writes a new message as an NPC, sees who does not know them, and the next form is empty', async ({
  asMaster: page,
}) => {
  const mock = new PhoneMock()
  mock.contacts = [OTHER_PLAYER, PLAYER]
  mock.books = [{ profile_id: OTHER_PLAYER_ID, npc_id: NPC.id, in_book: true, label: '' }]
  await mock.install(page)
  await mockActiveScene(page)
  await page.goto('./#/table')
  await openMasterPhone(page)
  await page.getByTestId('phone-tab-compose').click()
  const from = page.getByTestId('phone-compose-from')
  const to = page.getByTestId('phone-compose-to')
  const text = page.getByTestId('phone-compose-text')
  const hint = page.getByTestId('phone-compose-hint')
  const send = page.getByTestId('phone-compose-send')
  await expect(from).toHaveValue('anon')

  await from.selectOption(NPC.id)
  await text.fill('Ворота закрыты')
  await expect(send).toBeDisabled()
  await to.selectOption(PLAYER_ID)
  await expect(hint).toHaveAttribute('data-unknown', '1')
  await to.selectOption(OTHER_PLAYER_ID)
  await expect(hint).toHaveAttribute('data-unknown', '0')
  await to.selectOption('all')
  await expect(hint).toHaveAttribute('data-unknown', String(ALL_PLAYER_IDS.length - 1))

  // An unfinished message waits with its sender and recipient
  await page.getByTestId('phone-back').click()
  await page.getByTestId('phone-tab-compose').click()
  await expect(from).toHaveValue(NPC.id)
  await expect(to).toHaveValue('all')

  // The answer is lost after the message was saved: the second press repeats the same ids
  mock.loseSend = 'after'
  await send.click()
  await expect(page.getByTestId('phone-notice')).toBeVisible()
  await expect(text).toHaveValue('Ворота закрыты')
  mock.loseSend = null
  await send.click()
  await expect(phone(page)).toHaveAttribute('data-screen', 'messages')
  await expect(page.getByTestId('phone-thread')).toHaveCount(ALL_PLAYER_IDS.length)
  expect(mock.sent).toHaveLength(2)
  expect(mock.sent[1]).toEqual(mock.sent[0])
  expect(mock.sent[0].self).toBe(`npc:${NPC.id}`)
  expect(mock.sent[0].recipients.map((item) => item.to).sort()).toEqual(
    ALL_PLAYER_IDS.map((id) => `player:${id}`).sort(),
  )

  // One recipient: the conversation opens with the message in it
  await page.getByTestId('phone-tab-compose').click()
  await expect(from).toHaveValue('anon')
  await expect(text).toHaveValue('')
  await to.selectOption(PLAYER_ID)
  await text.fill('Не оборачивайся')
  await expect(send).toBeInViewport({ ratio: 1 })
  await send.click()
  await expect(phone(page)).toHaveAttribute('data-screen', 'chat')
  await expect(page.locator('[data-testid="message-bubble"][data-side="outgoing"]')).toHaveCount(1)
  expect(mock.sent[2]).toMatchObject({ self: 'anon', recipients: [{ to: PLAYER.key }], body: 'Не оборачивайся' })
})

test('Until the phone books are read, the new message does not claim that the sender is unknown', async ({
  asMaster: page,
}) => {
  const mock = new PhoneMock()
  mock.contacts = [OTHER_PLAYER, PLAYER]
  mock.books = [{ profile_id: OTHER_PLAYER_ID, npc_id: NPC.id, in_book: true, label: '' }]
  await mock.install(page)
  await mockActiveScene(page)
  let releaseBooks = () => {}
  const booksReady = new Promise<void>((resolve) => (releaseBooks = resolve))
  await page.route('**/rest/v1/phone_contacts*', async (route) => {
    await booksReady
    await route.fallback()
  })
  await page.goto('./#/table')
  await openMasterPhone(page)
  await page.getByTestId('phone-tab-compose').click()
  await page.getByTestId('phone-compose-from').selectOption(NPC.id)
  await page.getByTestId('phone-compose-to').selectOption('all')
  const hint = page.getByTestId('phone-compose-hint')
  await expect(hint).toHaveAttribute('data-unknown', '0')
  releaseBooks()
  await expect(hint).toHaveAttribute('data-unknown', String(ALL_PLAYER_IDS.length - 1))
})

test('The master deletes an own message by a second press; a player’s message has no delete', async ({
  asMaster: page,
}) => {
  const mock = new PhoneMock()
  const conversation = mock.thread(ANON, PLAYER)
  const ownId = mock.add(conversation, 'Не тот текст', { outgoing: true })
  const playerId = mock.add(conversation, 'Кто это?')
  await mock.install(page)
  await page.goto('./#/table')
  await expect(page.getByTestId('master-phone-count')).toHaveAttribute('data-count', '1')
  // The player wrote this one; the conversation itself is named from the master's side
  await expect(page.getByTestId('phone-notification-text')).toHaveText(`${PLAYER_NAME} → Аноним`)
  await openMasterPhone(page)
  await expect(thread(page, PLAYER.key).getByTestId('phone-row-name')).toHaveText(`Аноним → ${PLAYER_NAME}`)
  await thread(page, PLAYER.key).click()
  await expect(bubble(page, playerId).getByTestId('message-delete')).toHaveCount(0)

  // A new message does not take the focus away from what the master is about to press
  await expect(page.getByTestId('phone-input')).toBeFocused()
  await bubble(page, ownId).getByTestId('message-delete').focus()
  const nextId = mock.add(conversation, 'Эй')
  mock.signal()
  await expect(bubble(page, nextId)).toBeVisible()
  await expect(bubble(page, ownId).getByTestId('message-delete')).toBeFocused()

  await bubble(page, ownId).hover()
  await bubble(page, ownId).getByTestId('message-delete').click()
  await expect(bubble(page, ownId)).toBeVisible()
  await page.getByTestId('message-delete-confirm').click()
  await expect(bubble(page, ownId)).toHaveCount(0)
  await expect(bubble(page, playerId)).toBeVisible()
})

test('In a player’s phone the master sees the player’s names and who is behind them', async ({ asMaster: page }) => {
  const mock = new PhoneMock()
  const key = `npc:${NPC.id}`
  const hidden = party('unknown', key, '', { number: '4821', real_name: NPC.name })
  mock.contacts = [OTHER_PLAYER, ANON]
  mock.add(mock.thread(PLAYER, hidden, 'view'), 'Беги', { unread: false })
  await mock.install(page)
  await mockActiveScene(page)
  await page.goto('./#/table')
  await page.locator(`[data-testid="character-tab"][data-profile-id="${PLAYER_ID}"]`).click()
  await page.getByTestId('character-phone-open').click()
  await expect(thread(page, key).getByTestId('phone-row-name')).toHaveText(`Неизвестный [${NPC.name}]`)

  // The player saved the number: their name for it, still with the real one, and nothing here for the master to press
  hidden.name = 'Голос из будки'
  mock.contacts.push(hidden)
  mock.signal()
  await expect(thread(page, key).getByTestId('phone-row-name')).toHaveText(`Голос из будки [${NPC.name}]`)
  await thread(page, key).click()
  await expect(page.getByTestId('phone-chat-title')).toHaveText(`Голос из будки [${NPC.name}]`)
  await expect(page.getByTestId('phone-contact-edit')).toHaveCount(0)
  await page.getByTestId('phone-back').click()
  await page.getByTestId('phone-tab-contacts').click()
  await expect(contact(page, key)).toBeVisible()
  await expect(page.getByTestId('phone-contact-remove')).toHaveCount(0)
})

test('The master only looks into a player’s phone and edits the book there', async ({ asMaster: page }) => {
  const mock = new PhoneMock()
  mock.contacts = [OTHER_PLAYER]
  const conversation = mock.thread(PLAYER, OTHER_PLAYER, 'view')
  mock.add(conversation, 'Слышал?', { unread: false })
  await mock.install(page)
  await mockActiveScene(page)
  await page.goto('./#/table')
  await page.locator(`[data-testid="character-tab"][data-profile-id="${PLAYER_ID}"]`).click()
  await page.getByTestId('character-phone-open').click()
  await expect(phone(page)).toHaveAttribute('data-owner', PLAYER.key)
  await thread(page, OTHER_PLAYER.key).click()
  await expect(page.getByTestId('phone-chat-lock')).toHaveAttribute('data-reason', 'view')
  await expect(page.getByTestId('phone-input')).toHaveCount(0)
  expect(mock.readCalls).toBe(0)

  await page.getByTestId('phone-back').click()
  await page.getByTestId('phone-tab-contacts').click()
  await page.getByTestId('phone-contact-add').click()
  await expect(phone(page).locator(':focus')).toHaveCount(1)
  const search = page.getByTestId('phone-npc-search')
  await search.fill('нет такого')
  await expect(page.getByTestId('phone-npc')).toHaveCount(0)
  // Esc clears the search and leaves the phone open
  await search.press('Escape')
  await expect(search).toHaveValue('')
  await expect(phone(page)).toBeVisible()
  await page.locator(`[data-testid="phone-npc"][data-npc-id="${NPC.id}"]`).getByTestId('phone-npc-add').click()

  const added = contact(page, `npc:${NPC.id}`)
  await expect(added).toBeVisible()
  await added.getByTestId('phone-contact-remove').click()
  await expect(added.getByTestId('phone-contact-remove')).toHaveAttribute('data-confirm', 'true')
  await added.getByTestId('phone-contact-remove').click()
  await expect(added).toHaveCount(0)
})

test('New messages are counted in correct Russian', () => {
  const counts = [1, 2, 5, 11, 12, 21, 22, 111].map(formatNewMessages)
  expect(counts).toEqual([
    '1 новое сообщение',
    '2 новых сообщения',
    '5 новых сообщений',
    '11 новых сообщений',
    '12 новых сообщений',
    '21 новое сообщение',
    '22 новых сообщения',
    '111 новых сообщений',
  ])
})

test('The right to answer is lost while the player writes: the text comes back and the lock says why', async ({
  asPlayer: page,
}) => {
  const mock = new PhoneMock()
  const unknown = mock.thread(PLAYER, party('unknown', 'contact:a', '', { number: '4821' }))
  mock.add(unknown, 'Беги', { unread: false })
  await mock.install(page)
  await page.goto('./#/table')
  await openOwnPhone(page)
  await thread(page, 'contact:a').click()
  await page.getByTestId('phone-input').fill('Кто это?')

  mock.refuseSend = true
  unknown.locked = 'no-messages'
  await page.getByTestId('phone-send').click()
  await expect(page.getByTestId('phone-chat-lock')).toHaveAttribute('data-reason', 'no-messages')
  await expect(page.getByTestId('phone-notice')).toBeVisible()
  await expect(page.getByTestId('phone-input')).toHaveCount(0)
  await expect(page.locator('[data-testid="message-bubble"][data-side="outgoing"]')).toHaveCount(0)

  // The master adds the NPC to the book: the text is still there
  mock.refuseSend = false
  unknown.locked = null
  mock.signal()
  await expect(page.getByTestId('phone-input')).toHaveValue('Кто это?')
})

test('A conversation with a player removed from the game stays readable, without the input', async ({
  asPlayer: page,
}) => {
  const mock = new PhoneMock()
  mock.add(mock.thread(PLAYER, OTHER_PLAYER, 'archived'), 'До встречи', { unread: false })
  await mock.install(page)
  await page.goto('./#/table')
  await openOwnPhone(page)
  await thread(page, OTHER_PLAYER.key).click()
  await expect(page.getByTestId('message-bubble')).toHaveCount(1)
  await expect(page.getByTestId('phone-chat-lock')).toHaveAttribute('data-reason', 'archived')
  await expect(page.getByTestId('phone-input')).toHaveCount(0)
})

test('«Выйти» erases the unsent text: the next participant on the device does not find it', async ({
  asPlayer: page,
}) => {
  const mock = new PhoneMock()
  mock.add(mock.thread(PLAYER, ANON), 'Раз', { unread: false })
  await mock.install(page)
  // The session of storageState is shared with the other tests, so the server must not revoke it
  await page.route('**/auth/v1/logout*', (route) => route.fulfill({ status: 204 }))
  await page.goto('./#/table')
  await openOwnPhone(page)
  await thread(page, 'anon').click()
  await page.getByTestId('phone-input').fill('Секрет')
  await page.getByTestId('phone-close').click()
  await page.getByTestId('logout-button').click()

  // The same page without a reload: only the store can have forgotten the text
  await page.locator(`[data-testid="profile-tile"][data-profile-id="${PLAYER_ID}"]`).click()
  await page.getByTestId('password-input').fill(PLAYER_PASSWORD)
  await page.getByTestId('password-input').press('Enter')
  await openOwnPhone(page)
  await thread(page, 'anon').click()
  await expect(page.getByTestId('phone-feed')).toHaveAttribute('data-loaded', 'true')
  await expect(page.getByTestId('phone-input')).toHaveValue('')
})

test('A message is read only when the browser tab is visible', async ({ asPlayer: page }) => {
  const mock = new PhoneMock()
  const anon = mock.thread(PLAYER, ANON)
  mock.add(anon, 'Раз', { unread: false })
  await mock.install(page)
  await page.goto('./#/table')
  await openOwnPhone(page)
  await thread(page, 'anon').click()
  await expect.poll(() => mock.readCalls).toBe(1)

  const setVisibility = (state: string) =>
    page.evaluate((value) => {
      Object.defineProperty(document, 'visibilityState', { value, configurable: true })
      document.dispatchEvent(new Event('visibilitychange'))
    }, state)
  await setVisibility('hidden')
  const id = mock.add(anon, 'Два')
  mock.signal()
  await expect(bubble(page, id)).toBeVisible()
  expect(anon.unread.size).toBe(1)
  expect(mock.readCalls).toBe(1)
  await setVisibility('visible')
  await expect.poll(() => anon.unread.size).toBe(0)
})

test('The notification names the last of several senders, stays hidden in other sections and goes when all is read elsewhere', async ({
  asPlayer: page,
}) => {
  const mock = new PhoneMock()
  const anon = mock.thread(PLAYER, ANON)
  const other = mock.thread(PLAYER, OTHER_PLAYER)
  mock.add(anon, 'Раз')
  mock.add(other, 'Два')
  await mock.install(page)
  await page.goto('./#/table')
  const notification = page.getByTestId('phone-notification')
  await expect(page.getByTestId('phone-notification-text')).toHaveText(`${OTHER_PLAYER.name} и ещё 1`)
  await page.getByTestId('phone-notification-hide').click()
  await page.getByTestId('header-characters-link').click()
  await expect(page).toHaveURL(/#\/characters/)
  await expect(notification).toHaveCount(0)

  mock.add(anon, 'Три')
  mock.signal()
  await expect(notification).toHaveAttribute('data-count', '3')
  // Read on another device of the same profile
  anon.unread.clear()
  other.unread.clear()
  mock.signal()
  await expect(notification).toHaveCount(0)
})

test('The sound plays once per new message, also in an open phone, and not for what came before', async ({
  asPlayer: page,
}) => {
  // Counts the beeps instead of playing them: two tones each
  await page.addInitScript(() => {
    const param = { value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} }
    const node = { connect: (next: unknown) => next, gain: param }
    const counter = window as unknown as { tones: number; AudioContext: unknown }
    counter.tones = 0
    counter.AudioContext = class {
      state = 'running'
      currentTime = 0
      destination = {}
      createGain = () => node
      createOscillator = () => ({
        frequency: param,
        connect: () => node,
        start: () => (counter.tones += 1),
        stop: () => {},
      })
    }
  })
  const tones = () => page.evaluate(() => (window as unknown as { tones: number }).tones)
  const mock = new PhoneMock()
  const anon = mock.thread(PLAYER, ANON)
  mock.add(anon, 'Раз')
  await mock.install(page)
  await page.goto('./#/table')
  await expect(page.getByTestId('character-phone-count')).toHaveAttribute('data-count', '1')
  await openOwnPhone(page)
  await thread(page, 'anon').click()
  await expect.poll(() => anon.unread.size).toBe(0)
  expect(await tones()).toBe(0)

  const id = mock.add(anon, 'Два')
  mock.signal()
  await expect(bubble(page, id)).toBeVisible()
  await expect.poll(tones).toBe(2)
  // The same message comes from the conversation and from the unread list, and again with the next signal
  mock.signal()
  await expect.poll(() => anon.unread.size).toBe(0)
  const last = mock.add(anon, 'Три')
  mock.signal()
  await expect(bubble(page, last)).toBeVisible()
  await expect.poll(tones).toBe(4)
})

test('Text of a message stays text', async ({ asPlayer: page }) => {
  const mock = new PhoneMock()
  const text = '<img src=x onerror="window.hacked = 1"> https://example.com'
  const id = mock.add(mock.thread(PLAYER, ANON), text, { unread: false })
  await mock.install(page)
  await page.goto('./#/table')
  await openOwnPhone(page)
  await thread(page, 'anon').click()
  await expect(bubble(page, id)).toContainText(text)
  await expect(bubble(page, id).locator('img, a')).toHaveCount(0)
})

test('An NPC’s phone holds only that NPC, the master answers as them, and Esc closes the phone', async ({
  asMaster: page,
}) => {
  const mock = new PhoneMock()
  const npc = party('npc', `npc:${NPC.id}`, NPC.name)
  mock.add(mock.thread(npc, PLAYER), 'Где билет?')
  const other = mock.thread(ANON, OTHER_PLAYER)
  mock.add(other, 'Кто это?')
  mock.add(other, 'Эй')
  mock.contacts = [OTHER_PLAYER, PLAYER]
  await mock.install(page)
  await mockActiveScene(page)
  await page.goto('./#/table')
  await page.getByTestId('master-panel-toggle').click()
  await expect(page.getByTestId('master-panel')).toBeVisible()
  await page.getByTestId('character-npc-select').selectOption(NPC.id)
  await expect(page.getByTestId('character-phone-count')).toHaveAttribute('data-count', '1')
  await expect(page.getByTestId('master-phone-count')).toHaveAttribute('data-count', '3')

  await page.getByTestId('character-phone-open').click()
  await expect(page.getByTestId('master-panel')).toHaveCount(0)
  await expect(phone(page)).toHaveAttribute('data-owner', npc.key)
  await expect(page.getByTestId('phone-thread')).toHaveCount(1)
  await thread(page, PLAYER.key).click()
  // Enter sends nothing until the conversation is read
  await expect(page.getByTestId('phone-feed')).toHaveAttribute('data-loaded', 'true')
  await page.getByTestId('phone-input').fill('Билетов нет')
  await page.getByTestId('phone-input').press('Enter')
  await expect(page.locator('[data-testid="message-bubble"][data-status="sent"][data-side="outgoing"]')).toHaveCount(1)
  expect(mock.sent).toMatchObject([{ self: npc.key, recipients: [{ to: PLAYER.key }] }])

  await page.keyboard.press('Escape')
  await expect(phone(page)).toHaveCount(0)
})

test("The master's phone opens on a new message from the NPC on the card, from the anonym with a player there", async ({
  asMaster: page,
}) => {
  const mock = new PhoneMock()
  mock.contacts = [OTHER_PLAYER, PLAYER]
  await mock.install(page)
  await mockActiveScene(page)
  await page.goto('./#/table')
  await page.getByTestId('character-npc-select').selectOption(NPC.id)
  await openMasterPhone(page)
  const from = page.getByTestId('phone-compose-from')
  const text = page.getByTestId('phone-compose-text')
  await expect(phone(page)).toHaveAttribute('data-screen', 'compose')
  await expect(from).toHaveValue(NPC.id)

  // The next form of the same phone is from the same NPC
  await page.keyboard.press('Escape')
  await openMasterPhone(page)
  await page.getByTestId('phone-compose-to').selectOption(PLAYER_ID)
  await text.fill('Билетов нет')
  await page.getByTestId('phone-compose-send').click()
  await expect(phone(page)).toHaveAttribute('data-screen', 'chat')
  expect(mock.sent).toMatchObject([{ self: `npc:${NPC.id}`, recipients: [{ to: PLAYER.key }] }])
  await page.keyboard.press('Escape')
  await expect(phone(page)).toHaveCount(0)

  // With a player on the card the phone opens on the conversations, and an empty form is from the anonym
  await page.locator(`[data-testid="character-tab"][data-profile-id="${PLAYER_ID}"]`).click()
  await openMasterPhone(page)
  await expect(phone(page)).toHaveAttribute('data-screen', 'messages')
  await page.getByTestId('phone-tab-compose').click()
  await expect(from).toHaveValue('anon')
  await text.fill('Не дописано')
  await page.keyboard.press('Escape')
  await expect(phone(page)).toHaveCount(0)

  // An unfinished text stays, the sender is the NPC chosen now
  await page.getByTestId('character-npc-select').selectOption(NPC.id)
  await openMasterPhone(page)
  await expect(from).toHaveValue(NPC.id)
  await expect(text).toHaveValue('Не дописано')
})

test('The NPC of an unfinished message is deleted: the sender becomes the anonym and nothing is sent', async ({
  asMaster: page,
}) => {
  const mock = new PhoneMock()
  mock.contacts = [OTHER_PLAYER, PLAYER]
  await mock.install(page)
  await mockActiveScene(page)
  await page.goto('./#/table')
  await openMasterPhone(page)
  await page.getByTestId('phone-tab-compose').click()
  const from = page.getByTestId('phone-compose-from')
  await from.selectOption(NPC.id)
  await page.getByTestId('phone-compose-to').selectOption(PLAYER_ID)
  await page.getByTestId('phone-compose-text').fill('Ворота закрыты')

  await page.route(/\/rest\/v1\/npcs(\?|$)/, (route) => route.fulfill({ json: [] }))
  mock.signal()
  await expect(from).toHaveValue('anon')
  await expect(page.getByTestId('phone-compose-text')).toHaveValue('Ворота закрыты')
  expect(mock.sent).toHaveLength(0)
})

test('The notification folds into an icon by itself, waits under the pointer and the focus and opens again for a new message', async ({
  asPlayer: page,
}) => {
  await page.clock.install()
  const mock = new PhoneMock()
  const anon = mock.thread(PLAYER, ANON)
  mock.add(anon, 'Раз')
  await mock.install(page)
  // The clock moves the time limit of real requests too: a session check still on its way would fail and hide the phone
  const sessionChecked = Promise.all([
    page.waitForResponse('**/auth/v1/user'),
    page.waitForResponse('**/rest/v1/profiles?*'),
  ])
  await page.goto('./#/characters')
  await sessionChecked
  const notification = page.getByTestId('phone-notification')
  await expect(notification).toHaveAttribute('data-state', 'open')
  await notification.hover()
  await page.clock.runFor(20_000)
  await expect(notification).toHaveAttribute('data-state', 'open')
  await page.getByTestId('phone-notification-hide').focus()
  await page.mouse.move(0, 0)
  await page.clock.runFor(20_000)
  await expect(notification).toHaveAttribute('data-state', 'open')
  await page.getByTestId('phone-notification-hide').blur()
  await page.clock.runFor(9000)
  await expect(notification).toHaveAttribute('data-state', 'collapsed')
  await expect(notification).toHaveAttribute('data-count', '1')

  mock.add(anon, 'Два')
  mock.signal()
  await expect(notification).toHaveAttribute('data-count', '2')
  await expect(notification).toHaveAttribute('data-state', 'open')
  await page.clock.runFor(9000)
  await expect(notification).toHaveAttribute('data-state', 'collapsed')
  await page.getByTestId('phone-notification-open').click()
  await expect(phone(page)).toHaveAttribute('data-screen', 'chat')
  await expect.poll(() => anon.unread.size).toBe(0)
})
