// The section «Игроки» with the real database and the Edge Function. A player cannot be deleted, only removed from
// the game, so these tests need the temporary database of `npm run test:local`.
import type { Browser, Page } from '@playwright/test'
import { clientFor, expect, test } from './fixtures.ts'
import { ALL_PLAYER_IDS, PROFILE_IDS } from './test-profiles.ts'

test.skip(!process.env.TEST_LOCAL, 'Игроки остаются в базе навсегда: нужна временная')

const EMPTY_SEATS = 8 - ALL_PLAYER_IDS.length

const idsOf = (page: Page, testId: string) =>
  page.getByTestId(testId).evaluateAll((items) => items.map((item) => (item as HTMLElement).dataset.profileId))
const cardOf = (page: Page, id: string) => page.locator(`[data-testid="players-card"][data-profile-id="${id}"]`)
const removedOf = (page: Page, id: string) =>
  page.locator(`[data-testid="players-removed-row"][data-profile-id="${id}"]`)
const tileOf = (page: Page, id: string) => page.locator(`[data-testid="profile-tile"][data-profile-id="${id}"]`)

async function openSection(page: Page) {
  await page.goto('./#/players')
  await expect(page.getByTestId('players-cards')).toBeVisible()
}

async function openGuest(browser: Browser): Promise<Page> {
  const page = await (await browser.newContext()).newPage()
  await page.goto('./')
  await expect(page.getByTestId('profile-tile').first()).toBeEnabled()
  return page
}

async function submitPassword(page: Page, id: string, password: string) {
  await tileOf(page, id).click()
  await page.getByTestId('password-input').fill(password)
  await page.getByTestId('login-submit').click()
}

// Through the panel; resolves to the id and the password that the panel shows
async function addPlayer(page: Page, name: string, fill?: () => Promise<void>) {
  await page.getByTestId('players-add').click()
  await page.getByTestId('players-name-input').fill(name)
  await fill?.()
  await page.getByTestId('players-save').click()
  const created = page.getByTestId('players-created')
  await expect(created).toBeVisible()
  const id = (await created.getAttribute('data-profile-id'))!
  const password = await page.getByTestId('players-created-password').innerText()
  await expect(cardOf(page, id)).toBeVisible()
  return { id, password }
}

async function removePlayer(page: Page, id: string) {
  await cardOf(page, id).click()
  await page.getByTestId('players-remove').click()
  await page.getByTestId('players-remove').click()
  await expect(removedOf(page, id)).toBeVisible()
}

// Whatever a failed test has left: the next ones count on the usual players
test.afterEach(async ({ asMaster }) => {
  await asMaster.goto('./#/table')
  const client = await clientFor(asMaster)
  const { data } = await client.from('profiles').select('id').is('archived_at', null)
  const added = (data ?? []).filter(({ id }) => !PROFILE_IDS.includes(id))
  for (const { id } of added) await client.functions.invoke('manage-players', { body: { action: 'archive', id } })
})

test('мастер добавляет игрока, меняет пароль, убирает и возвращает', async ({ asMaster, browser }) => {
  test.setTimeout(90_000)
  await openSection(asMaster)
  const { id, password } = await addPlayer(asMaster, 'Новичок', () =>
    asMaster.getByTestId('players-place').selectOption('').then(),
  )
  expect(password).toMatch(/^[a-z0-9]{4}(-[a-z0-9]{4}){3}$/)
  expect(await idsOf(asMaster, 'players-card')).toEqual([id, ...ALL_PLAYER_IDS])
  await expect(cardOf(asMaster, id)).toHaveAttribute('data-status', 'offline')

  const player = await openGuest(browser)
  expect((await idsOf(player, 'profile-tile'))[0]).toBe(id)
  await submitPassword(player, id, password)
  await expect(player.getByTestId('table-screen')).toBeVisible()
  await expect(cardOf(asMaster, id)).toHaveAttribute('data-status', 'online')

  await test.step('карточка персонажа уже есть', async () => {
    await asMaster.getByTestId('players-open-character').click()
    await expect(asMaster.locator('[data-testid="character-card"][data-selected="true"]')).toHaveCount(1)
    await asMaster.getByTestId('header-table-link').click()
    await expect.poll(() => idsOf(asMaster, 'character-tab')).toEqual([id, ...ALL_PLAYER_IDS])
    await openSection(asMaster)
  })

  await test.step('новое имя и место видны игроку сразу', async () => {
    await cardOf(asMaster, id).click()
    await asMaster.getByTestId('players-name-input').fill('Другой')
    await asMaster.getByTestId('players-place').selectOption(ALL_PLAYER_IDS[0])
    await asMaster.getByTestId('players-save').click()
    await expect(asMaster.getByTestId('players-form')).toHaveCount(0)
    await expect(player.getByTestId('header-profile')).toHaveText('Другой')
    const [first, ...rest] = ALL_PLAYER_IDS
    await expect.poll(() => idsOf(asMaster, 'players-card')).toEqual([first, id, ...rest])
  })

  const newPassword = 'another-password'
  await test.step('новый пароль закрывает открытый сайт игрока', async () => {
    await cardOf(asMaster, id).click()
    await asMaster.getByTestId('players-password-input').fill(newPassword)
    await asMaster.getByTestId('players-save').click()
    await expect(asMaster.getByTestId('players-form')).toHaveCount(0)
    await expect(player.getByTestId('login-submit')).toBeVisible()
    await submitPassword(player, id, password)
    await expect(player.getByTestId('password-input')).toHaveAttribute('aria-invalid', 'true')
    await submitPassword(player, id, newPassword)
    await expect(player.getByTestId('table-screen')).toBeVisible()
  })

  // Opened before the removal: this page does not hear about it
  const late = await openGuest(browser)
  await removePlayer(asMaster, id)
  await expect(player.getByTestId('login-submit')).toBeVisible()
  await expect(tileOf(player, id)).toHaveCount(0)

  await test.step('вход убранного не проходит, его плитка пропадает', async () => {
    await submitPassword(late, id, newPassword)
    await expect(tileOf(late, id)).toHaveCount(0)
    await expect(late.getByTestId('password-input')).toHaveCount(0)
  })

  await removedOf(asMaster, id).click()
  await asMaster.getByTestId('players-restore').click()
  await expect.poll(() => idsOf(asMaster, 'players-card')).toEqual([...ALL_PLAYER_IDS, id])
  await player.reload()
  await submitPassword(player, id, newPassword)
  await expect(player.getByTestId('table-screen')).toBeVisible()
  await player.context().close()
  await late.context().close()
})

test('своя иконка ничего не выполняет и не загружает на экране входа', async ({ asMaster, browser }) => {
  const hostile = `<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" onload="window.hacked=1">
    <script>window.hacked = 1</script><style>/* ");} body{outline:9px solid red} */</style>
    <image href="https://outside.example/pixel.png" width="1" height="1"/><title>'"); body{outline:9px solid red}</title>
    <path d="M2 2h20v20H2z"/></svg>`
  await openSection(asMaster)
  const { id } = await addPlayer(asMaster, 'Со своей', async () => {
    await asMaster.getByTestId('players-icon-upload-input').setInputFiles({
      name: 'icon.svg',
      mimeType: 'image/svg+xml',
      buffer: Buffer.from(hostile),
    })
    await expect(asMaster.locator('[data-testid="players-icon"][data-icon="own"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })

  const context = await browser.newContext()
  const guest = await context.newPage()
  const outside: string[] = []
  guest.on('request', (request) => {
    if (request.url().includes('outside.example')) outside.push(request.url())
  })
  await guest.goto('./')
  const icon = tileOf(guest, id).locator('[data-icon="own"]')
  await expect(icon).toBeVisible()
  // The mask is a whole data address, so the quote inside has not closed it
  const mask = await icon.locator('span').evaluate((element) => getComputedStyle(element).maskImage)
  expect(mask).toMatch(/^url\("data:image\/svg\+xml,[^"]*"\)$/)
  await guest.waitForTimeout(500)
  expect(outside).toEqual([])
  expect(
    await guest.evaluate(() => [Reflect.get(window, 'hacked'), getComputedStyle(document.body).outlineWidth]),
  ).toEqual([undefined, expect.not.stringMatching('9px')])
  await context.close()
})

test('восемь игроков помещаются на вход и стол, девятого база не пускает', async ({ asMaster, browser }) => {
  test.setTimeout(90_000)
  await openSection(asMaster)
  const client = await clientFor(asMaster)
  const icons = ['moon', 'radio', 'camera', 'key', 'ticket', 'bolt', 'eye', 'flashlight']
  const create = (index: number, name: string) =>
    client.functions.invoke('manage-players', {
      body: {
        action: 'create',
        id: `player_${'abcdefgh'[index].repeat(4)}${Date.now().toString(36).slice(-8)}`,
        name,
        after: null,
        icon: icons[index],
        password: 'some-password',
      },
    })
  for (let index = 0; index < EMPTY_SEATS - 1; index++) {
    const { error } = await create(index, `Александ${index + 1}`)
    expect(error).toBeNull()
  }
  // One seat for two requests at once
  const last = await Promise.all([create(6, 'Щщщщщщщщщщ'), create(7, 'Шшшшшшшшшш')])
  expect(last.filter(({ error }) => !error)).toHaveLength(1)
  const refused = last.find(({ error }) => error)!
  expect(await refused.error.context.json()).toEqual({ error: 'PLAYERS_FULL' })

  await expect(asMaster.getByTestId('players-count')).toHaveAttribute('data-count', '8')
  await expect(asMaster.getByTestId('players-add')).toBeDisabled()
  await expect(asMaster.getByTestId('players-full')).toBeVisible()

  await test.step('вход 1280 × 720', async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } })
    const guest = await context.newPage()
    await guest.goto('./')
    await expect(guest.getByTestId('profile-tile')).toHaveCount(9)
    await guest.getByTestId('profile-tile').first().click()
    await expect(guest.getByTestId('password-input')).toBeVisible()
    const panel = (await guest.getByTestId('login-submit').locator('xpath=ancestor::form').boundingBox())!
    expect(panel.y).toBeGreaterThanOrEqual(36 + 76)
    expect(panel.y + panel.height).toBeLessThanOrEqual(720 - 52)
    await context.close()
  })

  await test.step('стол', async () => {
    await asMaster.getByTestId('header-table-link').click()
    await expect(asMaster.getByTestId('character-tab')).toHaveCount(8)
    const rows = await asMaster
      .getByTestId('character-tab')
      .evaluateAll((tabs) => [...new Set(tabs.map((tab) => tab.getBoundingClientRect().top))].length)
    expect(rows).toBe(2)
  })
})
