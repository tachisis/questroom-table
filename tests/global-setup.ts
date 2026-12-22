import { chromium, type FullConfig } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'

const PROFILES = [
  { id: 'master', passwordKey: 'TEST_PASSWORD_MASTER' },
  { id: 'den', passwordKey: 'TEST_PASSWORD_DEN' },
  { id: 'kolya', passwordKey: 'TEST_PASSWORD_KOLYA' },
  { id: 'kostya', passwordKey: 'TEST_PASSWORD_KOSTYA' },
  { id: 'vadim', passwordKey: 'TEST_PASSWORD_VADIM' },
]

export default async function globalSetup(config: FullConfig) {
  const baseURL = config.projects[0].use.baseURL!
  const missingPassword = PROFILES.find((profile) => !process.env[profile.passwordKey])
  if (missingPassword) {
    throw new Error(`Missing ${missingPassword.passwordKey} in .env.test.local or in the CI secrets`)
  }

  const authDirectory = join(process.cwd(), '.auth')
  await mkdir(authDirectory, { recursive: true })
  const browser = await chromium.launch()

  try {
    for (const profile of PROFILES) {
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
      const page = await context.newPage()
      await page.goto(baseURL)
      await page.locator(`[data-profile-id="${profile.id}"]`).click()
      await page.getByLabel('Пароль', { exact: true }).fill(process.env[profile.passwordKey]!)
      await page.getByRole('button', { name: 'Войти', exact: true }).click()
      await page.getByTestId('table-screen').waitFor({ state: 'visible' })
      await context.storageState({ path: join(authDirectory, `${profile.id}.json`) })
      await context.close()
    }
  } finally {
    await browser.close()
  }
}
