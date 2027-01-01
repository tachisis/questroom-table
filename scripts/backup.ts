// Dumps the project of the published site, PRODUCTION_SUPABASE_URL in src/game/game.ts (database, users and Storage files) into a dated folder outside the repository.
// Read-only for the project. How to run and restore: docs/backup.md
import { spawnSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve, sep } from 'node:path'
import { parseEnv } from 'node:util'
import { PRODUCTION_SUPABASE_URL } from '../src/game/game.ts'
import { SUPABASE_CLI } from './tools.ts'

const BUCKETS = ['location-maps', 'location-photos', 'scene-photos', 'portraits', 'world-images', 'handout-images']
const KEEP = 8
const NOT_MADE = 'Копия не сделана, прежние копии на месте.'
const COPY_NAME = /^\d{4}-\d{2}-\d{2}_\d{6}$/

let draft = ''

function fail(message: string): never {
  // A half-made copy still holds password hashes
  if (draft) rmSync(draft, { recursive: true, force: true })
  console.error(message)
  process.exit(1)
}

function runSupabase(args: string[], cwd?: string) {
  const { status, error } = spawnSync(process.execPath, [SUPABASE_CLI, ...args], { stdio: 'inherit', cwd })
  if (error || status !== 0) fail(`Не вышло: supabase ${args.join(' ')}\n${NOT_MADE}`)
}

const ref = /^https:\/\/([a-z0-9]+)\.supabase\.co\/?$/.exec(PRODUCTION_SUPABASE_URL)?.[1]
if (!ref) fail('PRODUCTION_SUPABASE_URL в src/game/game.ts не похож на https://<проект>.supabase.co')
if (spawnSync('docker', ['info'], { stdio: 'ignore' }).status !== 0)
  fail('Docker не запущен. Открой Docker Desktop, дождись запуска и повтори.')

// Only this user may read the copy: it holds emails and password hashes
process.umask(0o077)
// BACKUP_DIR from the shell, or from .env.local: a setting of one computer, which git ignores. Only this name is read
const LOCAL_ENV = join(import.meta.dirname, '..', '.env.local')
const configured =
  process.env.BACKUP_DIR || (existsSync(LOCAL_ENV) ? parseEnv(readFileSync(LOCAL_ENV, 'utf8')).BACKUP_DIR : '')
// The shell does not expand «~» in a file
const folder = (configured || '~/Backups/questroom-table').replace(/^~(?=$|[\\/])/, () => homedir())
// One folder per project, so a copy of another project never pushes out the copies of this one
const root = join(resolve(folder), ref)
// The repository is public. Checked before the folder is made, so the links are resolved on the part that exists
let existing = root
while (!existsSync(existing)) existing = dirname(existing)
if ((realpathSync(existing) + sep).startsWith(realpathSync('.') + sep))
  fail(`Папка копий лежит внутри репозитория: ${root}`)
mkdirSync(root, { recursive: true })

const now = new Date()
const two = (value: number) => String(value).padStart(2, '0')
const name =
  `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}` +
  `_${two(now.getHours())}${two(now.getMinutes())}${two(now.getSeconds())}`

function isRunning(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

// The folder gets its final name only after the checks: an interrupted run never looks like a copy.
// The process id in the name keeps the draft of a backup that runs right now in another terminal
for (const entry of readdirSync(root)) {
  const pid = /\.(\d+)\.partial$/.exec(entry)?.[1]
  if (pid && !isRunning(Number(pid))) rmSync(join(root, entry), { recursive: true })
}
draft = join(root, `${name}.${process.pid}.partial`)
const files = join(draft, 'files')
mkdirSync(files, { recursive: true })

console.log(`Проект ${ref}, копия в ${join(root, name)}`)
const remote = `--remote=${ref}`
runSupabase(['db', 'dump', remote, '-f', join(draft, 'roles.sql'), '--role-only'])
runSupabase(['db', 'dump', remote, '-f', join(draft, 'schema.sql')])
runSupabase([
  ...['db', 'dump', remote, '-f', join(draft, 'data.sql'), '--data-only', '--use-copy'],
  ...['-x', 'storage.buckets_vectors', '-x', 'storage.vector_indexes'],
])

// A new project gives every table and function to guests by default, and pg_dump does not take that back.
// The rights of this project, its own defaults for new tables included, come later in the same file.
const schema = join(draft, 'schema.sql')
const revokes = ['TABLES', 'FUNCTIONS', 'SEQUENCES'].map(
  (kind) =>
    `ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON ${kind} FROM anon, authenticated, service_role;\n`,
)
if (statSync(schema).size) writeFileSync(schema, revokes.join('') + readFileSync(schema, 'utf8'))

// schema.sql has only our own schema. The rules of Storage and Realtime live in schemas of the platform: without them
// a restored site opens no pictures and shows nobody online
const platform = join(draft, 'platform.sql')
runSupabase(['db', 'dump', remote, '-f', platform, '-s', 'storage,realtime'])
// A semicolon inside a quoted string or name does not end the statement
const policies = readFileSync(platform, 'utf8').match(/^CREATE POLICY (?:'[^']*'|"[^"]*"|[^'";])*;$/gm) ?? []
writeFileSync(join(draft, 'policies.sql'), policies.map((policy) => `${policy}\n`).join(''))
rmSync(platform)

for (const file of ['roles.sql', 'schema.sql', 'policies.sql', 'data.sql'])
  if (!statSync(join(draft, file)).size) fail(`Файл ${file} пустой. ${NOT_MADE}`)

const COPY_ESCAPES: Record<string, string> = { b: '\b', f: '\f', n: '\n', r: '\r', t: '\t', v: '\v' }

// COPY writes a tab, a line break or a backslash inside a value as \t, \n, \\
function unescapeCopy(value: string): string {
  return value.replace(/\\(.)/g, (_, char: string) => COPY_ESCAPES[char] ?? char)
}

// Rows of one table in data.sql: COPY "schema"."table" ("a", "b") FROM stdin; … \.
function readRows(sql: string, table: string): Record<string, string>[] {
  const block = new RegExp(
    `^COPY ${table.replaceAll('.', '\\.')} \\((.*)\\) FROM stdin;\\n([\\s\\S]*?)^\\\\\\.$`,
    'm',
  ).exec(sql)
  if (!block) fail(`В data.sql нет таблицы ${table}. ${NOT_MADE}`)
  const columns = block[1].split(', ').map((column) => column.replaceAll('"', ''))
  const lines = block[2].split('\n').filter(Boolean)
  return lines.map((line) =>
    Object.fromEntries(line.split('\t').map((value, index) => [columns[index], unescapeCopy(value)])),
  )
}

const data = readFileSync(join(draft, 'data.sql'), 'utf8')
if (!readRows(data, '"public"."profiles"').length || !readRows(data, '"auth"."users"').length)
  fail(`В копии нет профилей или пользователей. ${NOT_MADE}`)

const objects = readRows(data, '"storage"."objects"')
const unknown = objects.find((object) => !BUCKETS.includes(object.bucket_id))
if (unknown) fail(`Новое хранилище «${unknown.bucket_id}»: добавь его в BUCKETS в scripts/backup.ts.`)
// The dashboard keeps an emptied folder alive with this empty object: there is nothing to check in it
const pictures = objects.filter((object) => !/(^|\/)\.emptyFolderPlaceholder$/.test(object.name))
for (const bucket of BUCKETS)
  if (pictures.some((object) => object.bucket_id === bucket))
    // A relative destination, from inside the draft: the CLI reads the drive of `C:\…` as the scheme of an address
    runSupabase(['storage', 'cp', '-r', `ss:///${bucket}`, 'files', remote, '-j', '4', '--experimental'], draft)

const missing = pictures.filter((object) => {
  const path = join(files, object.bucket_id, object.name)
  return !existsSync(path) || !statSync(path).size
})
if (missing.length)
  fail(`Не скачались файлы (${missing.length}), первый: ${missing[0].bucket_id}/${missing[0].name}. Запусти ещё раз.`)

renameSync(draft, join(root, name))
draft = ''
const copies = readdirSync(root)
  .filter((entry) => COPY_NAME.test(entry))
  .sort()
for (const old of copies.slice(0, -KEEP)) rmSync(join(root, old), { recursive: true })

console.log(`Готово. База и файлы (${pictures.length}). Копий на диске: ${Math.min(copies.length, KEEP)}.`)
console.log('Внутри адреса и хэши паролей: храни копию только в личном облаке, не в репозитории.')
