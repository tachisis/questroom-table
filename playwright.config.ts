import { defineConfig } from '@playwright/test'
import { existsSync } from 'node:fs'
import { SITE_PATH } from './src/game/game.ts'

// Test Supabase project and passwords. Also reaches the dev server below: env beats .env files in Vite.
// In CI there is no file: the workflow passes the same variables from repository secrets.
// `npm run test:local` passes the variables of its own database, and nothing of the test project may mix in.
const TEST_ENV = '.env.test.local'
if (!process.env.TEST_LOCAL && (!process.env.CI || existsSync(TEST_ENV))) process.loadEnvFile(TEST_ENV)

// Own port with strictPort: never reuse a `npm run dev` that talks to the real project.
// --bypass-lock: Vite refuses a second dev server for the project otherwise
const URL = `http://localhost:5174${SITE_PATH}`

export default defineConfig({
  testDir: 'tests',
  expect: { timeout: 10_000 },
  // One unstable test in `read` would skip the whole `write` project; a passed retry is still reported as flaky
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: { baseURL: URL, viewport: { width: 1280, height: 800 } },
  globalSetup: './tests/global-setup.ts',
  // Table tests share one table_state row and one Presence channel with every open page, so they run one by one
  // and after `read`: a parallel login would change the online count. If `read` fails, `write` is skipped.
  projects: [
    { name: 'read', testMatch: '**/*.spec.ts', testIgnore: '**/table-online.*.spec.ts' },
    { name: 'write', testMatch: '**/table-online.*.spec.ts', workers: 1, dependencies: ['read'] },
  ],
  webServer: { command: 'npm run dev:test -- --port 5174 --strictPort --bypass-lock', url: URL },
})
