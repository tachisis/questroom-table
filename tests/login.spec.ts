// Login screen and session lifecycle against the test Supabase project. States: docs/login.md
import { test, expect, type Page } from '@playwright/test'

const PASSWORD = process.env.TEST_PASSWORD_DEN!
const HINT = 'Выбери профиль, затем введи пароль.'

const field = (page: Page) => page.getByLabel('Пароль', { exact: true })
const table = (page: Page) => page.getByRole('heading', { name: 'Стол' })

async function fillLogin(page: Page, password = PASSWORD) {
  await page.goto('./')
  await page.getByRole('button', { name: 'Дэн' }).click()
  await field(page).fill(password)
}

async function login(page: Page) {
  await fillLogin(page)
  await page.getByRole('button', { name: 'Войти' }).click()
  await expect(table(page)).toBeVisible()
}

test('вход с верным паролем открывает стол', async ({ page }) => {
  await login(page)
  await expect(page.getByRole('button', { name: 'Выйти' })).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Основная навигация' })).toBeVisible()
  await expect(page.locator('.news-ticker')).toBeVisible()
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

test('сессия переживает перезагрузку, «Выйти» её закрывает', async ({ page }) => {
  await login(page)
  await page.reload()
  await expect(table(page)).toBeVisible()

  await page.getByRole('button', { name: 'Выйти' }).click()
  await expect(page.getByText(HINT)).toBeVisible()
  await page.reload()
  await expect(page.getByText(HINT)).toBeVisible()
  await expect(table(page)).toBeHidden()
})

test('нет связи с сервером, «Повторить» возвращает выбор профиля', async ({ page }) => {
  const blocked = (url: URL) => url.href.startsWith(process.env.VITE_SUPABASE_URL!)
  await page.route(blocked, (route) => route.abort())
  await page.goto('./')
  await expect(page.getByText('Нет связи с сервером')).toBeVisible()

  await page.unroute(blocked)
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
  await expect(field(page)).toHaveValue(PASSWORD)
  await page.getByRole('button', { name: 'Войти' }).click()
  await expect(table(page)).toBeVisible()

  await page.setViewportSize({ width: 1279, height: 800 })
  await expect(stub).toBeVisible()
  await expect(table(page)).toBeHidden()
  await page.setViewportSize({ width: 1280, height: 800 })
  await expect(table(page)).toBeVisible()
})
