import { test as base, type Page } from '@playwright/test'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { join } from 'node:path'
import type { Database } from '../src/lib/supabase/database.types.ts'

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
    const context = await browser.newContext({ storageState: join(process.cwd(), '.auth/player.json') })
    const page = await context.newPage()
    await use(page)
    await context.close()
  },
})

// The browser's own session, so the client acts with the same rights as the page
export async function clientFor(page: Page): Promise<SupabaseClient<Database>> {
  const url = process.env.VITE_SUPABASE_URL!
  const storageKey = `sb-${new URL(url).hostname.split('.')[0]}-auth-token`
  const stored = await page.evaluate((key) => localStorage.getItem(key), storageKey)
  const session: unknown = stored ? JSON.parse(stored) : null
  if (typeof session !== 'object' || session === null || !('access_token' in session)) {
    throw new Error('storageState has no Supabase session')
  }
  const accessToken = String(session.access_token)
  return createClient<Database>(url, process.env.VITE_SUPABASE_PUBLISHABLE_KEY!, {
    accessToken: async () => accessToken,
  })
}

export { expect } from '@playwright/test'
