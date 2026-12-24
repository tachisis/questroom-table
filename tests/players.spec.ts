// The section «Игроки» with the answers of the server made up: refusals, lost connection, half-done changes
import type { Page, Request, Route } from '@playwright/test'
import { expect, test } from './fixtures.ts'
import { mockRealtime } from './realtime-mock.ts'

interface Row {
  id: string
  name: string
  icon: string | null
  icon_svg: string | null
  email: string
  archived_at: string | null
}
const row = (id: string, name: string, icon: string | null, archived_at: string | null = null): Row => ({
  id,
  name,
  icon,
  icon_svg: null,
  email: `${id}@example.test`,
  archived_at,
})

// Everything the section reads and writes; `answer` replaces the next answer of the function or of update_player
class PlayersMock {
  rows = [
    row('player_1', 'Игрок 1', 'microphone'),
    row('player_2', 'Игрок 2', 'moon'),
    row('player_3', 'Убранный', 'moon', '2026-01-02T10:00:00Z'),
  ]
  calls: Record<string, unknown>[] = []
  answer: ((route: Route, body: Record<string, unknown>) => Promise<unknown>) | null = null
  listFails = false

  async install(page: Page) {
    await page.route('**/rest/v1/profiles?*', async (route) => {
      const isSection = route.request().url().includes('neq.master')
      if (isSection) return this.listFails ? route.abort() : route.fulfill({ json: this.rows })
      const list = (await (await route.fetch()).json()) as Row[]
      return route.fulfill({ json: [...list.filter(({ id }) => id === 'master'), ...this.rows] })
    })
    await page.route('**/rest/v1/characters?select=profile_id*', (route) =>
      route.fulfill({ json: [{ profile_id: 'player_1', name: 'Имя персонажа', portrait_path: null }] }),
    )
    const respond = async (route: Route, action?: string) => {
      const body = { ...(action && { action }), ...(route.request() as Request).postDataJSON() }
      this.calls.push(body)
      const answer = this.answer
      this.answer = null
      if (answer) return answer(route, body)
      return route.fulfill({ json: action ? null : {} })
    }
    await page.route('**/functions/v1/manage-players', (route) => respond(route))
    await page.route('**/rest/v1/rpc/update_player', (route) => respond(route, 'update'))
  }
}
const refuse =
  (error: string, status = 400) =>
  (route: Route) =>
    route.fulfill({ status, json: { error } })

const mock = { current: new PlayersMock() }
test.beforeEach(async ({ asMaster: page }) => {
  mock.current = new PlayersMock()
  await mockRealtime(page)
  await mock.current.install(page)
  await page.goto('./#/players')
  await expect(page.getByTestId('players-card')).toHaveCount(2)
})
test.afterEach(({ asMaster }) => asMaster.unrouteAll({ behavior: 'ignoreErrors' }))

const cardOf = (page: Page, id: string) => page.locator(`[data-testid="players-card"][data-profile-id="${id}"]`)
const iconOf = (page: Page, icon: string) => page.locator(`[data-testid="players-icon"][data-icon="${icon}"]`)
const removedRow = (page: Page) => page.getByTestId('players-removed-row')

test('форма нового игрока: свободная иконка и пароль уже стоят, занятое и пустое имя не проходит', async ({
  asMaster: page,
}) => {
  await page.getByTestId('players-add').click()
  await expect(iconOf(page, 'microphone')).toBeDisabled()
  await expect(iconOf(page, 'snake')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('players-place')).toHaveValue('player_2')
  const password = page.getByTestId('players-password-input')
  const first = await password.inputValue()
  await page.getByTestId('players-password-generate').click()
  expect(await password.inputValue()).not.toBe(first)

  await page.getByTestId('players-save').click()
  await expect(page.getByTestId('players-name-error')).toBeVisible()
  const name = page.getByTestId('players-name-input')
  for (const taken of ['игрок 1', ' Мастер ', 'аноним', 'УБРАННЫЙ']) {
    await name.fill('Новый')
    await expect(page.getByTestId('players-name-error')).toHaveCount(0)
    await name.fill(taken)
    await expect(page.getByTestId('players-name-error')).toBeVisible()
  }
  await name.fill('Новый')
  await password.fill('короткий')
  await page.getByTestId('players-save').click()
  await expect(page.getByTestId('players-password-error')).toBeVisible()
  expect(mock.current.calls).toEqual([])
})

test('отказ сервера оставляет введённое, повтор отправляет новый ID', async ({ asMaster: page }) => {
  await page.getByTestId('players-add').click()
  await page.getByTestId('players-name-input').fill('Новый')
  mock.current.answer = refuse('PLAYERS_FULL')
  await page.getByTestId('players-save').click()
  await expect(page.getByTestId('players-form-error')).toBeVisible()
  await expect(page.getByTestId('players-name-input')).toHaveValue('Новый')

  await page.getByTestId('players-save').click()
  await expect(page.getByTestId('players-created')).toBeVisible()
  const [first, second] = mock.current.calls
  expect(first).toMatchObject({ action: 'create', name: 'Новый', after: 'player_2', icon: 'snake', iconSvg: null })
  expect(second.id).not.toBe(first.id)
  await expect(page.getByTestId('players-created-password')).toHaveText(String(second.password))
})

test('связь пропала после создания: игрок в списке, и пароль всё равно показан', async ({ asMaster: page }) => {
  await page.getByTestId('players-add').click()
  await page.getByTestId('players-name-input').fill('Новый')
  mock.current.answer = async (route, body) => {
    mock.current.rows.push(row(String(body.id), 'Новый', 'snake'))
    await route.abort()
  }
  await page.getByTestId('players-save').click()
  await expect(page.getByTestId('players-created')).toBeVisible()
  await expect(page.getByTestId('players-card')).toHaveCount(3)
})

test('связь пропала до создания: форма остаётся и говорит об этом', async ({ asMaster: page }) => {
  await page.getByTestId('players-add').click()
  await page.getByTestId('players-name-input').fill('Новый')
  mock.current.answer = (route) => route.abort()
  await page.getByTestId('players-save').click()
  await expect(page.getByTestId('players-form-error')).toBeVisible()
  await expect(page.getByTestId('players-save')).toBeEnabled()
})

test('уход во время создания не уносит пароль с экрана', async ({ asMaster: page }) => {
  await page.getByTestId('players-add').click()
  await page.getByTestId('players-name-input').fill('Новый')
  let release = () => {}
  const wait = new Promise<void>((resolve) => (release = resolve))
  mock.current.answer = async (route) => {
    await wait
    await route.fulfill({ json: {} })
  }
  await page.getByTestId('players-save').click()
  await cardOf(page, 'player_1').click()
  release()
  await expect(page.getByTestId('players-created-password')).toBeVisible()
})

test('уход с правками спрашивает; сохранение нового игрока из вопроса показывает пароль', async ({
  asMaster: page,
}) => {
  await cardOf(page, 'player_1').click()
  await cardOf(page, 'player_2').click()
  await expect(page.getByTestId('players-form')).toHaveAttribute('data-profile-id', 'player_2')
  await page.getByTestId('players-password-input').fill('длинный пароль')
  await page.getByTestId('header-table-link').click()
  await page.getByTestId('materials-leave-stay').click()
  await expect(page.getByTestId('players-password-input')).toHaveValue('длинный пароль')
  await page.getByTestId('players-cancel').click()
  await page.getByTestId('materials-leave-discard').click()
  await expect(page.getByTestId('players-form')).toHaveCount(0)
  expect(mock.current.calls).toEqual([])

  await page.getByTestId('players-add').click()
  await page.getByTestId('players-name-input').fill('Новый')
  await page.getByTestId('header-table-link').click()
  await page.getByTestId('materials-leave-save').click()
  await expect(page.getByTestId('players-created-password')).toBeVisible()
  await expect(page.getByTestId('materials-leave-dialog')).toHaveCount(0)
})

test('профиль сохраняется сам, когда мастер вышел из поля, а пароль ждёт своей кнопки', async ({ asMaster: page }) => {
  await cardOf(page, 'player_2').click()
  const save = page.getByTestId('players-save')
  await expect(save).toHaveAttribute('data-save-state', 'saved')
  await page.getByTestId('players-name-input').fill('Друг')
  await page.waitForTimeout(900)
  expect(mock.current.calls).toEqual([])
  await page.getByTestId('players-name-input').fill('Другой')
  mock.current.answer = async (route) => {
    mock.current.rows[1].name = 'Другой'
    await route.fulfill({ json: null })
  }
  const change = page.getByTestId('players-password-save')
  await expect(change).toBeDisabled()
  await page.getByTestId('players-password-input').fill('короткий')
  await expect(cardOf(page, 'player_2')).toContainText('Другой')
  await expect(change).toBeDisabled()
  await page.getByTestId('players-password-input').fill('длинный пароль')

  mock.current.answer = async (route) => {
    mock.current.rows = [mock.current.rows[1], mock.current.rows[0], mock.current.rows[2]]
    await route.fulfill({ json: null })
  }
  await page.getByTestId('players-place').selectOption('')
  await expect(page.getByTestId('players-card').first()).toHaveAttribute('data-profile-id', 'player_2')
  await expect(save).toHaveAttribute('data-save-state', 'saved')
  await page.waitForTimeout(900)
  expect(mock.current.calls.map(({ action }) => action)).toEqual(['update', 'update'])
  expect(mock.current.calls[0]).toMatchObject({ p_name: 'Другой', p_after: 'player_1', p_icon: 'moon' })
  expect(mock.current.calls[1]).toMatchObject({ p_after: '' })

  mock.current.answer = refuse('PASSWORD_WEAK')
  await change.click()
  await expect(page.getByTestId('players-password-failed')).toBeVisible()
  await change.click()
  await expect(page.getByTestId('players-password-changed')).toBeVisible()
  await expect(page.getByTestId('players-password-input')).toHaveValue('')
  await page.getByTestId('players-cancel').click()
  await expect(page.getByTestId('players-form')).toHaveCount(0)
})

test('занятое имя не уходит на сервер, уход спрашивает; из вопроса сохраняются и профиль, и пароль', async ({
  asMaster: page,
}) => {
  await cardOf(page, 'player_2').click()
  await page.getByTestId('players-name-input').fill('Игрок 1')
  await page.getByTestId('players-password-input').fill('длинный пароль')
  await expect(page.getByTestId('players-name-error')).toBeVisible()
  await expect(page.getByTestId('players-save')).toBeDisabled()
  await page.getByTestId('players-name-input').fill('Другой')
  await page.getByTestId('header-table-link').click()
  await page.getByTestId('materials-leave-save').click()
  await expect(page.getByTestId('players-screen')).toHaveCount(0)
  expect(mock.current.calls.map(({ action }) => action)).toEqual(['update', 'set-password'])
})

test('пароль новый, но сеансы не закрылись: форма говорит об этом и даёт повторить', async ({ asMaster: page }) => {
  await cardOf(page, 'player_2').click()
  await page.getByTestId('players-password-input').fill('длинный пароль')
  mock.current.answer = refuse('PLAYER_SESSIONS_OPEN', 502)
  await page.getByTestId('players-password-save').click()
  await expect(page.getByTestId('players-password-failed')).toContainText('Пароль уже новый')

  await page.getByTestId('players-password-save').click()
  await expect(page.getByTestId('players-password-changed')).toBeVisible()
  expect(mock.current.calls.map(({ action }) => action)).toEqual(['set-password', 'set-password'])
})

test('своя иконка: не SVG и большой файл не меняют выбор', async ({ asMaster: page }) => {
  await cardOf(page, 'player_1').click()
  const input = page.getByTestId('players-icon-upload-input')
  const load = (content: string, mimeType = 'image/svg+xml') =>
    input.setInputFiles({ name: 'icon.svg', mimeType, buffer: Buffer.from(content) })
  const svg = (inner: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9">${inner}</svg>`

  for (const [content, type] of [
    ['png', 'image/png'],
    ['<svg', undefined],
    ['<html xmlns="http://www.w3.org/1999/xhtml"/>', undefined],
    [svg(`<path d="${'M0 0'.repeat(3000)}"/>`), undefined],
  ] as const) {
    await load(content, type)
    await expect(page.getByTestId('players-icon-error')).toBeVisible()
    await expect(iconOf(page, 'microphone')).toHaveAttribute('aria-pressed', 'true')
    await iconOf(page, 'microphone').click()
    await expect(page.getByTestId('players-icon-error')).toHaveCount(0)
  }

  await load(svg('<path d="M1 1h7v7H1z"/>'))
  await expect(iconOf(page, 'own')).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(() => mock.current.calls.length).toBe(1)
  await expect(page.getByTestId('players-save')).toHaveAttribute('data-save-state', 'saved')
  expect(mock.current.calls[0]).toMatchObject({ p_icon: null, p_icon_svg: svg('<path d="M1 1h7v7H1z"/>') })
})

test('убрали, но вход в Auth не закрылся: панель предлагает закончить', async ({ asMaster: page }) => {
  await cardOf(page, 'player_2').click()
  const remove = page.getByTestId('players-remove')
  await remove.click()
  expect(mock.current.calls).toEqual([])
  mock.current.answer = async (route) => {
    mock.current.rows[1].archived_at = '2026-01-03T10:00:00Z'
    await refuse('PLAYER_NOT_BLOCKED', 502)(route)
  }
  await remove.click()
  await expect(page.getByTestId('players-not-blocked')).toBeVisible()
  await page.getByTestId('players-block').click()
  await expect(page.getByTestId('players-not-blocked')).toHaveCount(0)
  await expect(page.getByTestId('players-removed')).toBeVisible()
  expect(mock.current.calls.map(({ action }) => action)).toEqual(['archive', 'archive'])
})

test('вернули с новой иконкой: открывается форма и говорит о замене', async ({ asMaster: page }) => {
  await removedRow(page).click()
  mock.current.answer = async (route, body) => {
    expect(body.icons).toContain('snake')
    Object.assign(mock.current.rows[2], { archived_at: null, icon: 'snake' })
    await route.fulfill({ json: { icon: 'snake' } })
  }
  await page.getByTestId('players-restore').click()
  await expect(page.getByTestId('players-form')).toHaveAttribute('data-profile-id', 'player_3')
  await expect(page.getByTestId('players-form-notice')).toBeVisible()
})

test('список не загрузился: повтор открывает раздел', async ({ asMaster: page }) => {
  mock.current.listFails = true
  await page.reload()
  await expect(page.getByTestId('materials-error')).toBeVisible()
  mock.current.listFails = false
  await page.getByTestId('materials-retry').click()
  await expect(page.getByTestId('players-card')).toHaveCount(2)
})

test('игрок не видит раздела ни в меню, ни по адресу', async ({ asPlayer: page }) => {
  await page.goto('./#/players')
  await expect(page.getByTestId('table-screen')).toBeVisible()
  await expect(page).toHaveURL(/#\/table$/)
  await expect(page.getByTestId('header-players-link')).toHaveCount(0)
})
