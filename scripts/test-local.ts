// Runs the Playwright tests on a temporary local Supabase in Docker: the migrations of this branch, a master and four players.
// The database is new in every run and is deleted afterwards. No other Supabase project is ever touched.
// With --site there are no tests: the site itself runs on this database until Ctrl+C (npm run dev:local).
// All tests: npm run test:local. Chosen files: npm run test:local -- tests/phone.spec.ts
import { spawn, spawnSync, type ChildProcess } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import ts from 'typescript'
import { PLAYWRIGHT_CLI, SUPABASE_CLI, VITE_CLI } from './tools.ts'

const PROJECT = 'questroom-table-test-local'
const PASSWORD = 'local-test-password'
const INTERRUPTED = 130
// Not the default 5432x: a local Supabase of another project may be running on this computer
const API_PORT = 54421
const DB_PORT = 54422
const SHADOW_PORT = 54420
const API_URL = `http://127.0.0.1:${API_PORT}`
// The site does not use these services
const EXCLUDED = 'studio,imgproxy,logflare,vector,mailpit,postgres-meta,supavisor'

// One folder per computer, not per checkout: the ports are shared too
const workdir = join(tmpdir(), PROJECT)
const lock = join(tmpdir(), `${PROJECT}.pid`)

// Neutral participants: the migration leaves the database without people. Auth cannot sign in a user whose token columns
// are null. The players are added by the same function as on the site, on behalf of the master.
const PLAYER_IDS = [1, 2, 3, 4].map((number) => `player_00000000000${number}`)
const PLAYER_ICONS = ['microphone', 'snake', 'dog', 'ferret']
const createUsersSql = (emails: string[]) => `
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at, confirmation_token, recovery_token, email_change, email_change_token_new
)
select
  '00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated', email,
  extensions.crypt('${PASSWORD}', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{}',
  now(), now(), '', '', '', ''
from unnest(array['${emails.join("', '")}']) as email;
`
const PLAYERS_SQL = `
select set_config('request.jwt.claims', json_build_object('sub', auth_user_id, 'role', 'authenticated')::text, false)
from public.profiles where id = 'master';
${PLAYER_IDS.map((id, index) => `select public.create_player('${id}', 'Игрок ${index + 1}', null, '${PLAYER_ICONS[index]}', null);`).join('\n')}
update public.characters as c set name = 'Персонаж ' || p.position from public.profiles as p where p.id = c.profile_id;
`

// Settings of the shell must not change what the commands work with: SUPABASE_PROJECT_ID, for one, renames the
// containers, and VITE_SUPABASE_URL of a hosted project would win over everything and send the tests there
const environment = Object.fromEntries(
  Object.entries(process.env).filter(([name]) => !/^(SUPABASE_|VITE_SUPABASE_|TEST_PASSWORD_)/.test(name)),
)
const cliEnvironment = {
  ...environment,
  // Docker Hub has the same images as the default registry, which some networks block
  SUPABASE_INTERNAL_IMAGE_REGISTRY: process.env.SUPABASE_INTERNAL_IMAGE_REGISTRY ?? 'docker.io',
}

let child: ChildProcess | undefined
let interrupted = false
// Ctrl+C reaches the child by itself; this process stays to delete the database
process.on('SIGINT', () => (interrupted = true))
for (const signal of ['SIGTERM', 'SIGHUP'] as const)
  process.on(signal, () => {
    interrupted = true
    child?.kill(signal)
  })

function waitForExit(started: ChildProcess): Promise<number> {
  return new Promise((resolve, reject) => {
    started.on('error', reject)
    // `close`, not `exit`: all output has been read by then
    started.on('close', (code) => resolve(code ?? 1))
  })
}

// The CLI reports its progress to stderr. Its stdout is a table of local keys, but for an AI agent also the error,
// so it is shown only after a failure
async function runSupabase(command: string, args: string[], isCleanup = false): Promise<string> {
  const started = spawn(process.execPath, [SUPABASE_CLI, command, '--workdir', workdir, ...args], {
    stdio: ['inherit', 'pipe', 'inherit'],
    env: cliEnvironment,
    detached: isCleanup,
    // A detached process gets a console window of its own on Windows
    windowsHide: true,
  })
  // No signal may stop the cleanup halfway: neither Ctrl+C (detached) nor one passed on from this process
  child = isCleanup ? undefined : started
  let output = ''
  started.stdout.setEncoding('utf8').on('data', (text: string) => (output += text))
  const code = await waitForExit(started)
  if (code === 0) return output
  if (!interrupted || isCleanup) console.error(output)
  throw new Error(`Не вышло: supabase ${command}, причина выше.`)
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
  cpSync('supabase/functions', join(target, 'functions'), { recursive: true })
  // create-master.sql wants the master to be the only user, with any email; create_player looks for its own login
  const seed = [
    createUsersSql(['master@example.local']),
    readFileSync('supabase/create-master.sql', 'utf8'),
    createUsersSql(PLAYER_IDS.map((id) => `${id}@questroom.local`)),
    PLAYERS_SQL,
  ]
  writeFileSync(join(target, 'seed.sql'), seed.join('\n'))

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

async function readPublishableKey(): Promise<string> {
  const key: unknown = JSON.parse(await runSupabase('status', ['-o', 'json'])).PUBLISHABLE_KEY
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
  return {
    ...environment,
    ...Object.fromEntries(profileIds.map((id) => [`TEST_PASSWORD_${id.toUpperCase()}`, PASSWORD])),
    VITE_SUPABASE_URL: API_URL,
    VITE_SUPABASE_PUBLISHABLE_KEY: key,
    // playwright.config.ts then skips .env.test.local
    TEST_LOCAL: '1',
  }
}

const stopDatabase = () => runSupabase('stop', ['--project-id', PROJECT, '--no-backup'], true)

async function runOnLocalDatabase(args: string[], isSite: boolean): Promise<number> {
  writeProject()
  // Left over from a run that was killed
  await stopDatabase()
  if (interrupted) return INTERRUPTED
  await runSupabase('start', ['-x', EXCLUDED])
  if (interrupted) return INTERRUPTED
  const key = await readPublishableKey()
  const profileIds = await readProfileIds(key)
  if (interrupted) return INTERRUPTED

  if (isSite) {
    console.log(`\nПустая временная база готова: мастер и четыре игрока, пароль у всех ${PASSWORD}.`)
    console.log('Ctrl+C останавливает сайт и удаляет базу со всем, что в ней создано.\n')
    // Vite refuses a second dev server for the project otherwise, and `npm run dev` may be open
    child = spawn(process.execPath, [VITE_CLI, '--bypass-lock'], {
      stdio: 'inherit',
      env: testEnvironment(key, profileIds),
    })
    const code = await waitForExit(child)
    return interrupted ? 0 : code
  }

  // Table tests depend on the project `read`: without --no-deps one chosen file would bring all of `read` along.
  // One worker then keeps the table tests apart from the others.
  const chosen = args.length ? ['--no-deps', '--workers=1', ...args] : []
  child = spawn(process.execPath, [PLAYWRIGHT_CLI, 'test', ...chosen], {
    stdio: 'inherit',
    env: testEnvironment(key, profileIds),
  })
  return waitForExit(child)
}

if (spawnSync('docker', ['info'], { stdio: 'ignore' }).status !== 0) {
  console.error('Docker не запущен. Открой Docker Desktop (в Linux запусти dockerd), дождись запуска и повтори.')
  process.exit(1)
}
if (existsSync(lock) && isRunning(Number(readFileSync(lock, 'utf8')))) {
  console.error(`Локальные тесты или сайт на временной базе уже запущены в другом окне. Если это не так, удали ${lock}`)
  process.exit(1)
}
writeFileSync(lock, String(process.pid))

try {
  const args = process.argv.slice(2)
  process.exitCode = await runOnLocalDatabase(args, args.includes('--site'))
} catch (error) {
  if (!interrupted) console.error(error instanceof Error ? error.message : error)
  process.exitCode = interrupted ? INTERRUPTED : 1
} finally {
  try {
    await stopDatabase()
  } catch (error) {
    console.error(error instanceof Error ? error.message : error)
    console.error('Временная база осталась в Docker. Её удалит следующий запуск этой команды.')
    process.exitCode = 1
  }
  rmSync(workdir, { recursive: true, force: true })
  rmSync(lock, { force: true })
}
