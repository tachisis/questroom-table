import { test as base, type Page } from '@playwright/test'
import { join } from 'node:path'

interface Fixtures {
  asMaster: Page
  asPlayer: Page
}

export const test = base.extend<Fixtures>({
  asMaster: async ({ browser }, use) => {
    const context = await browser.newContext({ storageState: join(process.cwd(), '.auth/master.json') })
    const page = await context.newPage()
    await use(page)
    await context.close()
  },
  asPlayer: async ({ browser }, use) => {
    const context = await browser.newContext({ storageState: join(process.cwd(), '.auth/den.json') })
    const page = await context.newPage()
    await use(page)
    await context.close()
  },
})

export { expect } from '@playwright/test'
