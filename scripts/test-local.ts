// Runs the Playwright tests on a temporary local Supabase in Docker: all migrations of this branch, one user per profile.
// The database is new in every run and is deleted afterwards. No other Supabase project is ever touched.
// All tests: npm run test:local. Chosen files: npm run test:local -- tests/phone.spec.ts
import { spawn, spawnSync, type ChildProcess } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import ts from 'typescript'

const PROJECT = 'questroom-table-test-local'
const PASSWORD = 'local-test-password'
// Not the default 5432x: a local Supabase of another project may be running on this computer
const API_PORT = 54421
const DB_PORT = 54422
const SHADOW_PORT = 54420
const API_URL = `http://127.0.0.1:${API_PORT}`
// The site does not use these services
const EXCLUDED = 'studio,imgproxy,edge-runtime,logflare,vector,mailpit,postgres-meta,supavisor'

// One folder per computer, not per checkout: the ports are shared too
const workdir = join(tmpdir(), PROJECT)
const lock = join(tmpdir(), `${PROJECT}.pid`)

// A migration links every profile to its Auth user and fails without them, so they are added right after the profiles.
// Auth cannot sign in a user whose token columns are null.
const USERS_MIGRATION = '20261212000001_local_test_users.sql'
const USERS_SQL = `
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at, confirmation_token, recovery_token, email_change, email_change_token_new
)
select
  '00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated', email,
  extensions.crypt('${PASSWORD}', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{}',
  now(), now(), '', '', '', ''
from public.profiles;
`
// Migrations leave ids in place of names: the names are data of a game
const SEED_SQL = `update public.profiles set name = 'Игрок ' || position where id <> 'master';\n`

let child: ChildProcess | undefined
let interrupted = false
// Ctrl+C reaches the child by itself; this process stays to delete the database
process.on('SIGINT', () => (interrupted = true))
for (const signal of ['SIGTERM', 'SIGHUP'] as const)
  process.on(signal, () => {
    interrupted = true
    child?.kill(signal)
  })

function run(command: string, args: string[], env = process.env, detached = false): Promise<number> {
  // The CLI reports its progress to stderr; its stdout is only a table of local keys
  const stdout = command === 'supabase' ? 'ignore' : 'inherit'
  return new Promise((resolve, reject) => {
    child = spawn(command, args, { stdio: ['inherit', stdout, 'inherit'], env, detached })
    child.on('error', reject)
    child.on('exit', (code) => resolve(code ?? 1))
  })
}

function isRunning(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

function writeProject() {
  rmSync(workdir, { recursive: true, force: true })
  const target = join(workdir, 'supabase')
  mkdirSync(target, { recursive: true })
  cpSync('supabase/migrations', join(target, 'migrations'), { recursive: true })
  writeFileSync(join(target, 'migrations', USERS_MIGRATION), USERS_SQL)
  writeFileSync(join(target, 'seed.sql'), SEED_SQL)

  const { config, error } = ts.parseConfigFileTextToJson('config.jsonc', readFileSync('supabase/config.jsonc', 'utf8'))
  if (error) throw new Error('Не удалось прочитать supabase/config.jsonc')
  config.project_id = PROJECT
  config.api.port = API_PORT
  config.db.port = DB_PORT
  config.db.shadow_port = SHADOW_PORT
  // New tables get only explicit rights, as in the hosted projects
  config.api.auto_expose_new_tables = false
  // Every test run signs in many times from one address
  Object.assign(config.auth.rate_limit, { sign_in_sign_ups: 10_000, token_refresh: 10_000 })
  writeFileSync(join(target, 'config.jsonc'), JSON.stringify(config, null, 2))
}

function readPublishableKey(): string {
  const { stdout } = spawnSync('supabase', ['status', '--workdir', workdir, '-o', 'json'], { encoding: 'utf8' })
  const key: unknown = JSON.parse(stdout).PUBLISHABLE_KEY
  if (typeof key !== 'string') throw new Error('Локальный Supabase не вернул publishable key')
  return key
}

async function readProfileIds(key: string): Promise<string[]> {
  const response = await fetch(`${API_URL}/rest/v1/profiles?select=id`, { headers: { apikey: key } })
  if (!response.ok) throw new Error(`Не удалось прочитать профили: ${response.status} ${await response.text()}`)
  const profiles: { id: string }[] = await response.json()
  return profiles.map(({ id }) => id)
}

function testEnvironment(key: string, profileIds: string[]): NodeJS.ProcessEnv {
  // Settings of a hosted project in the shell would win over everything and send the tests there
  const inherited = Object.entries(process.env).filter(([name]) => !/^(VITE_SUPABASE_|TEST_PASSWORD_)/.test(name))
  return {
    ...Object.fromEntries(inherited),
    ...Object.fromEntries(profileIds.map((id) => [`TEST_PASSWORD_${id.toUpperCase()}`, PASSWORD])),
    VITE_SUPABASE_URL: API_URL,
    VITE_SUPABASE_PUBLISHABLE_KEY: key,
    // playwright.config.ts then skips .env.test.local
    TEST_LOCAL: '1',
  }
}

// Detached: Ctrl+C must not stop the cleanup halfway
const stopDatabase = () =>
  run('supabase', ['stop', '--workdir', workdir, '--project-id', PROJECT, '--no-backup'], process.env, true)

async function testOnLocalDatabase(args: string[]): Promise<number> {
  writeProject()
  // Left over from a run that was killed
  await stopDatabase()
  if (interrupted) return 130
  // Docker Hub has the same images as the default registry, which some networks block
  const env = { SUPABASE_INTERNAL_IMAGE_REGISTRY: 'docker.io', ...process.env }
  const started = await run('supabase', ['start', '--workdir', workdir, '-x', EXCLUDED], env)
  if (interrupted) return 130
  if (started !== 0) throw new Error('Локальный Supabase не запустился, причина выше.')

  const key = readPublishableKey()
  // Table tests depend on the project `read`: without --no-deps one chosen file would bring all of `read` along.
  // One worker then keeps the table tests apart from the others.
  const chosen = args.length ? ['--no-deps', '--workers=1', ...args] : []
  return run('playwright', ['test', ...chosen], testEnvironment(key, await readProfileIds(key)))
}

if (spawnSync('docker', ['info'], { stdio: 'ignore' }).status !== 0) {
  console.error('Docker не запущен. Открой Docker Desktop (в Linux запусти dockerd), дождись запуска и повтори.')
  process.exit(1)
}
if (existsSync(lock) && isRunning(Number(readFileSync(lock, 'utf8')))) {
  console.error(`Локальные тесты уже идут в другом окне. Если это не так, удали ${lock}`)
  process.exit(1)
}
writeFileSync(lock, String(process.pid))

try {
  process.exitCode = await testOnLocalDatabase(process.argv.slice(2))
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
} finally {
  await stopDatabase()
  rmSync(workdir, { recursive: true, force: true })
  rmSync(lock, { force: true })
}
