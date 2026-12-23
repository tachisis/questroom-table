import { chromium, type FullConfig } from '@playwright/test'
import { createClient } from '@supabase/supabase-js'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { MASTER_PASSWORD, PARTICIPANTS_ENV, PLAYER_ID, PLAYER_PASSWORD } from './test-profiles.ts'

// Sessions are saved by role, not by the id of the player
const PROFILES = [
  { file: 'master', id: 'master', password: MASTER_PASSWORD },
  { file: 'player', id: PLAYER_ID, password: PLAYER_PASSWORD },
]

async function readParticipants(): Promise<{ id: string; name: string }[]> {
  const client = createClient(process.env.VITE_SUPABASE_URL!, process.env.VITE_SUPABASE_PUBLISHABLE_KEY!)
  const { data, error } = await client.from('profiles').select('id, name').order('position')
  if (error) throw new Error(`Could not read the profiles of the test project: ${error.message}`)
  return data
}

export default async function globalSetup(config: FullConfig) {
  const baseURL = config.projects[0].use.baseURL!
  if (PROFILES.some((profile) => !profile.password)) {
    throw new Error(
      'Set TEST_PASSWORD_MASTER and TEST_PASSWORD_<ID> of a player in .env.test.local or in the CI secrets',
    )
  }
  const participants = await readParticipants()
  if (!participants.some(({ id }) => id === PLAYER_ID)) throw new Error(`The test project has no player «${PLAYER_ID}»`)
  // The tests need two more players: other recipients of secrets and messages
  if (participants.length < 4) throw new Error('The test project needs the master and at least three players')
  process.env[PARTICIPANTS_ENV] = JSON.stringify(participants)

  const authDirectory = join(process.cwd(), '.auth')
  await mkdir(authDirectory, { recursive: true })
  const browser = await chromium.launch()

  try {
    for (const profile of PROFILES) {
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
      const page = await context.newPage()
      await page.goto(baseURL)
      await page.locator(`[data-profile-id="${profile.id}"]`).click()
      await page.getByLabel('Пароль', { exact: true }).fill(profile.password)
      await page.getByRole('button', { name: 'Войти', exact: true }).click()
      await page.getByTestId('table-screen').waitFor({ state: 'visible' })
      await context.storageState({ path: join(authDirectory, `${profile.file}.json`) })
      await context.close()
    }
  } finally {
    await browser.close()
  }
}
