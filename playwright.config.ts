import { defineConfig } from '@playwright/test'

// Test Supabase project and passwords. Also reaches the dev server below: env beats .env files in Vite.
process.loadEnvFile('.env.test.local')

// Own port with strictPort: never reuse a `npm run dev` that talks to the real project.
// --bypass-lock: Vite refuses a second dev server for the project otherwise
const URL = 'http://localhost:5174/questroom-table/'

export default defineConfig({
  testDir: 'tests',
  expect: { timeout: 10_000 },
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
