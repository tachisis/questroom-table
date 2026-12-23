// Login screen, session entry and route behavior against the test Supabase project.
import { test, expect } from './fixtures.ts'
import type { Page } from '@playwright/test'
import { PLAYER_ID, PLAYER_PASSWORD } from './test-profiles.ts'

const HINT = 'Выбери профиль, затем введи пароль.'

const field = (page: Page) => page.getByLabel('Пароль', { exact: true })
const tile = (page: Page, id: string) => page.locator(`[data-testid="profile-tile"][data-profile-id="${id}"]`)
const table = (page: Page) => page.getByTestId('table-screen')

async function fillLogin(page: Page, password = PLAYER_PASSWORD) {
  await page.goto('./')
  await tile(page, PLAYER_ID).click()
  await field(page).fill(password)
}

async function login(page: Page) {
  await fillLogin(page)
  await page.getByRole('button', { name: 'Войти' }).click()
  await expect(table(page)).toBeVisible()
}

async function watchForLoginScreen(page: Page) {
  await page.addInitScript(() => {
    const key = 'questroom-login-screen-appeared'
    sessionStorage.setItem(key, 'false')
    new MutationObserver(() => {
      if (document.querySelector('.profile-tile')) sessionStorage.setItem(key, 'true')
    }).observe(document, { childList: true, subtree: true })
  })
}

const blockSupabase = (url: URL) => url.href.startsWith(process.env.VITE_SUPABASE_URL!)

// Changes fields of the saved Supabase session before the app reads it, on every load of the page
async function editStoredSession(page: Page, fields: Record<string, string | number>) {
  await page.addInitScript((fields) => {
    const key = Object.keys(localStorage).find((name) => name.startsWith('sb-') && name.endsWith('-auth-token'))
    if (!key) return
    localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key)!), ...fields }))
  }, fields)
}

test('вход с верным паролем открывает стол', async ({ page }) => {
  await login(page)
  await expect(page.getByRole('button', { name: 'Выйти' })).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Основная навигация' })).toBeVisible()
  await expect(page.getByTestId('scene-line')).toBeVisible()
  await expect
    .poll(() =>
      page.locator('.inner-layout .scene-image').evaluate((element) => getComputedStyle(element).animationName),
    )
    .toBe('none')
})

test('неверный пароль: ошибка, поле в фокусе, на стол не пускает', async ({ page }) => {
  await fillLogin(page, 'definitely-wrong')
  await page.getByRole('button', { name: 'Войти' }).click()
  await expect(page.getByText('Неверный пароль')).toBeVisible()
  await expect(field(page)).toHaveAttribute('aria-invalid', 'true')
  await expect(field(page)).toBeFocused()
  await expect(table(page)).toBeHidden()
})

test('сессия переживает перезагрузку, «Выйти» закрывает её', async ({ page }) => {
  await watchForLoginScreen(page)
  await login(page)
  await page.evaluate(() => sessionStorage.setItem('questroom-login-screen-appeared', 'false'))
  await page.reload()
  await expect(table(page)).toBeVisible()
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem('questroom-login-screen-appeared'))).toBe('false')

  await page.getByRole('button', { name: 'Выйти' }).click()
  await expect(page.getByText(HINT)).toBeVisible()
  await expect(page).toHaveURL(/#\/table$/)
})

test('сохранённая сессия открывает адресованный стол без экрана входа', async ({ asPlayer }) => {
  await watchForLoginScreen(asPlayer)
  await asPlayer.goto('./#/table')
  await expect(table(asPlayer)).toBeVisible()
  await expect(asPlayer.locator('.inner-layout')).toBeVisible()
  await expect(asPlayer.getByTestId('inner-header')).toBeVisible()
  await expect(asPlayer.getByTestId('scene-line')).toBeVisible()
  await expect
    .poll(() => asPlayer.evaluate(() => sessionStorage.getItem('questroom-login-screen-appeared')))
    .toBe('false')
})

test('сохранённая сессия остаётся открытой без связи; повтор проверяет сессию', async ({ asPlayer }) => {
  await asPlayer.route(blockSupabase, (route) => route.abort())
  await asPlayer.goto('./#/table')
  await expect(table(asPlayer)).toBeVisible()
  await expect(asPlayer.getByTestId('connection-overlay')).toContainText('Нет связи с сервером')

  await asPlayer.unroute(blockSupabase)
  await asPlayer.getByRole('button', { name: 'Повторить' }).click()
  await expect(asPlayer.getByRole('heading', { name: 'Нет связи с сервером' })).toBeHidden()
})

// No reload or retry here: refreshing would rotate the refresh token that other tests share via .auth/player.json
test('истёкший токен без связи: стол открыт, панель «Нет связи с сервером»', async ({ asPlayer }) => {
  test.setTimeout(60_000)
  await editStoredSession(asPlayer, { expires_at: 1 })
  await asPlayer.route(blockSupabase, (route) => route.abort())
  await asPlayer.goto('./#/table')
  await expect(table(asPlayer)).toBeVisible()
  // supabase-js retries the token refresh for up to 30 s before giving up
  await expect(asPlayer.getByTestId('connection-overlay')).toContainText('Нет связи с сервером', { timeout: 40_000 })
})

test('сервер отклонил токен: экран выбора профиля, повторный вход сохраняет адрес', async ({ asPlayer }) => {
  // the session looks valid locally, so only the server check in the background can reject it
  await editStoredSession(asPlayer, { access_token: 'broken' })
  await asPlayer.goto('./#/table')
  await expect(asPlayer.getByText(HINT)).toBeVisible()
  await tile(asPlayer, PLAYER_ID).click()
  await field(asPlayer).fill(PLAYER_PASSWORD)
  await asPlayer.getByRole('button', { name: 'Войти' }).click()
  await expect(table(asPlayer)).toBeVisible()
  await expect(asPlayer).toHaveURL(/#\/table$/)
})

test('пустой и неизвестный адрес заменяется адресом стола', async ({ page }) => {
  await page.goto('./')
  await expect(page).toHaveURL(/#\/table$/)
  await page.goto('./#/nope')
  await expect(page).toHaveURL(/#\/table$/)
  await expect(page.getByText(HINT)).toBeVisible()
})

test('нет связи без сессии, «Повторить» возвращает выбор профиля', async ({ page }) => {
  await page.route(blockSupabase, (route) => route.abort())
  await page.goto('./')
  await expect(page.getByText('Нет связи с сервером')).toBeVisible()

  await page.unroute(blockSupabase)
  await page.getByRole('button', { name: 'Повторить' }).click()
  await expect(page.getByText(HINT)).toBeVisible()
})

test('маленькое окно: заглушка на входе и на столе, ввод и сессия сохраняются', async ({ page }) => {
  const stub = page.getByRole('heading', { name: 'Нужен экран побольше' })

  await fillLogin(page)
  await page.setViewportSize({ width: 1200, height: 700 })
  await expect(stub).toBeVisible()
  await expect(page.getByText('Сейчас: 1200 × 700')).toBeVisible()
  await expect(field(page)).toBeHidden()

  await page.setViewportSize({ width: 1280, height: 800 })
  await expect(field(page)).toHaveValue(PLAYER_PASSWORD)
  await page.getByRole('button', { name: 'Войти' }).click()
  await expect(table(page)).toBeVisible()

  await page.setViewportSize({ width: 1279, height: 800 })
  await expect(stub).toBeVisible()
  await expect(table(page)).toBeHidden()
  await page.setViewportSize({ width: 1280, height: 800 })
  await expect(table(page)).toBeVisible()
})

const LIST_URL = '**/rest/v1/profiles?*'
const listOf = (...players: { name: string; icon: string | null }[]) => [
  { id: 'master', name: 'Мастер', icon: 'skull', email: 'master@example.test' },
  ...players.map((player, index) => ({ ...player, id: `player_${index + 1}`, email: `${index + 1}@example.test` })),
]
const tileIds = (page: Page) =>
  page.getByTestId('profile-tile').evaluateAll((tiles) => tiles.map((item) => (item as HTMLElement).dataset.profileId))

test('плитки входа берутся из списка сервера: любое число игроков, порядок, запасная иконка', async ({ page }) => {
  const players = [
    { name: 'Игрок 1', icon: 'dog' },
    { name: 'Игрок 2', icon: null },
    { name: 'Игрок 3', icon: 'no-such-icon' },
    { name: 'Игрок 4', icon: 'constructor' },
    { name: 'Игрок 5', icon: 'ferret' },
  ]
  await page.route(LIST_URL, (route) => route.fulfill({ json: listOf(...players) }))
  await page.goto('./')
  await expect(tile(page, 'player_1')).toBeEnabled()
  expect(await tileIds(page)).toEqual(['player_1', 'player_2', 'player_3', 'player_4', 'player_5', 'master'])
  await expect(tile(page, 'player_1').locator('[data-icon="dog"]')).toBeVisible()
  for (const id of ['player_2', 'player_3', 'player_4']) {
    await expect(tile(page, id).locator('svg')).toBeVisible()
    await expect(tile(page, id).locator('[data-icon]')).toHaveCount(0)
  }
})

test('пока список грузится: пустые плитки, а при повторном открытии прошлый список', async ({ page }) => {
  let list = listOf({ name: 'Игрок 1', icon: 'dog' })
  let release = () => {}
  await page.route(LIST_URL, async (route) => {
    await new Promise<void>((resolve) => (release = resolve))
    await route.fulfill({ json: list })
  })
  await page.goto('./')
  await expect(page.getByTestId('profile-tile-empty')).toHaveCount(5)
  await expect(page.getByTestId('profile-tile')).toHaveCount(0)
  release()
  await expect(tile(page, 'player_1')).toBeEnabled()
  await expect(page.getByTestId('profile-tile-empty')).toHaveCount(0)

  list = listOf({ name: 'Игрок 1', icon: 'dog' }, { name: 'Игрок 2', icon: 'ferret' })
  await page.reload()
  await expect(tile(page, 'player_1')).toBeDisabled()
  await expect(page.getByTestId('profile-tile')).toHaveCount(2)
  release()
  await expect(tile(page, 'player_2')).toBeEnabled()
})
