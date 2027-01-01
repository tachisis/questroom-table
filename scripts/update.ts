// Brings a new release of Questroom Table into a copy of the repository (README, «Обновления копии»): fetches it, merges
// it into a branch of its own, so that the owner can try it before main, and lists what is to be done with the database.
// It never pushes and never touches Supabase. `npm run update` takes the newest release, `npm run update -- v1.2.0` a given one.
// No dependencies: a copy can run it without `npm install`.
import { spawnSync } from 'node:child_process'

// Not SOURCE_URL of src/game/game.ts: a copy puts its own address there
const UPSTREAM = process.env.UPSTREAM_URL ?? 'https://github.com/tachisis/questroom-table'
// Apart from refs/tags, so that the releases of the copy itself never clash with these
const REFS = 'refs/upstream-tags'
const VERSION = /^v(\d+)\.(\d+)\.(\d+)$/

function git(...args: string[]) {
  // quotepath: names of files with Russian letters stay readable
  const { status, stdout, stderr, error } = spawnSync('git', ['-c', 'core.quotepath=false', ...args], {
    encoding: 'utf8',
  })
  if (error) fail('Не найден git. Установи его с https://git-scm.com и открой терминал заново.')
  return { ok: status === 0, out: stdout.trim(), error: stderr.trim() }
}

function fail(message: string): never {
  console.error(message)
  process.exit(1)
}

function lines(text: string): string[] {
  return text ? text.split('\n') : []
}

function compareVersions(a: string, b: string): number {
  const [left, right] = [a, b].map((tag) => VERSION.exec(tag)!.slice(1).map(Number))
  return left[0] - right[0] || left[1] - right[1] || left[2] - right[2]
}

// The parts of docs/updates.md for the releases that this copy does not have yet
function releaseNotes(text: string, missing: Set<string>): string {
  return text
    .split(/^(?=## )/m)
    .filter((part) => {
      const title = part.slice(3, part.indexOf('\n')).trim()
      // «Следующий релиз» is filled only if a release was tagged without naming its part
      if (title === 'Следующий релиз') return part.trim() !== '## Следующий релиз'
      return missing.has(`v${title}`)
    })
    .map((part) => part.trim())
    .reverse() // the file has the newest first, but they are carried out from the oldest
    .join('\n\n')
}

if (!git('rev-parse', '--git-dir').ok)
  fail(
    'Эта папка скачана архивом, обновить её нельзя. Склонируй свой репозиторий (README, «Обновления копии») и запусти команду там.',
  )
const branch = git('branch', '--show-current').out
if (branch !== 'main') fail(`Обновляется ветка main, а сейчас открыта «${branch}». Переключись: git switch main`)
if (git('status', '--porcelain', '--untracked-files=no').out)
  fail(
    'Есть несохранённые изменения. Сначала сделай commit (или дорешай прошлое обновление), потом запусти команду снова.',
  )
if (!git('var', 'GIT_COMMITTER_IDENT').ok)
  fail(
    'Git не знает, кто ты. Выполни один раз:\n  git config --global user.name "Имя"\n  git config --global user.email "почта"',
  )

// The copy may have been edited on GitHub since the last time
if (git('rev-parse', '--abbrev-ref', '@{upstream}').ok) {
  const pulled = git('pull', '--ff-only')
  if (!pulled.ok)
    fail(
      `Не вышло забрать изменения из твоего репозитория. Выполни git pull --no-rebase --no-edit (или нажми Pull в GitHub Desktop) и запусти команду снова. Ошибка:\n${pulled.error}`,
    )
}

const fetched = git('fetch', '--no-tags', '--prune', UPSTREAM, `+refs/tags/v*:${REFS}/v*`)
if (!fetched.ok) fail(`Не вышло скачать релизы из ${UPSTREAM}:\n${fetched.error}`)
const releases = lines(git('for-each-ref', '--format=%(refname)', REFS).out)
  .map((ref) => ref.slice(REFS.length + 1))
  .filter((tag) => VERSION.test(tag))
  .sort(compareVersions)

const target = process.argv[2] ?? releases.at(-1)
if (!target || !releases.includes(target))
  fail(`Нет релиза ${target ?? ''}. Есть: ${releases.join(', ') || 'ни одного'}`)
const ref = `${REFS}/${target}`

const has = (tag: string) => git('merge-base', '--is-ancestor', `${REFS}/${tag}`, 'HEAD').ok
if (has(target)) {
  console.log(`Обновлять нечего: релиз ${target} уже есть в этой копии.`)
  process.exit(0)
}
if (!git('merge-base', 'HEAD', ref).ok)
  fail(
    'У этой копии нет общей истории с Questroom Table: она сделана не через Import repository. Сама команда её не обновит.',
  )

const update = `update-${target}`
if (git('rev-parse', '--verify', '--quiet', `refs/heads/${update}`).ok)
  fail(
    `Этот релиз уже лежит в ветке ${update}: открой её (git switch ${update}) и проверь, потом действуй по README, «Обновления копии».\n` +
      `Начать заново: git branch -D ${update}`,
  )

// What the release brings, counted from the last common commit
const changed = (filter: string, path: string) =>
  lines(git('diff', '--name-only', `--diff-filter=${filter}`, `HEAD...${ref}`, '--', path).out)
const migrations = changed('A', 'supabase/migrations')
const functions = [...new Set(changed('ACMRD', 'supabase/functions').map((file) => file.split('/')[2]))]
const missing = new Set(releases.filter((tag) => compareVersions(tag, target) <= 0 && !has(tag)))
const notes = releaseNotes(git('show', `${ref}:docs/updates.md`).out, missing)

const created = git('switch', '--create', update)
if (!created.ok) fail(`Не вышло создать ветку ${update}:\n${created.error}`)
const merged = git('merge', '--no-ff', '-m', `Обновление до ${target}`, ref)
if (!merged.ok) {
  const conflicts = lines(git('diff', '--name-only', '--diff-filter=U').out)
  if (!conflicts.length) {
    git('switch', 'main')
    git('branch', '-D', update)
    fail(`Не вышло влить ${target}:\n${merged.error || merged.out}`)
  }
  console.log(`\nРелиз ${target} скачан, но в этих файлах твои правки пересеклись с новыми:`)
  console.log(conflicts.map((file) => `  ${file}`).join('\n'))
  console.log(
    'Открой каждый и найди строки <<<<<<<, ======= и >>>>>>>. Выше ======= твой вариант, ниже новый.\n' +
      'Оставь свои тексты, добавь то новое, чего у тебя не было, и сотри эти три строки.\n' +
      `Потом: git add <файл>, и в конце git commit --no-edit. Передумал: git merge --abort, git switch main, git branch -d ${update}`,
  )
} else console.log(`\nРелиз ${target} влит в новую ветку ${update}. Ветка main, GitHub и база пока не менялись.`)

console.log('\nЧто сделать с базой до публикации:')
if (!migrations.length && !functions.length) console.log('  ничего: новых миграций и функций нет.')
for (const file of migrations) console.log(`  миграция ${file.split('/').at(-1)}`)
for (const name of functions) console.log(`  функция ${name}`)
if (notes) console.log(`\nИз описания релизов (docs/updates.md). Прочитай до того, как менять базу:\n\n${notes}`)
console.log(
  '\nСначала проверь эту версию у себя: npm ci, потом npm run dev:local (нужен Docker Desktop).\n' +
    'Что делать дальше — в README, «Обновления копии».',
)
// Conflicts are not done yet
if (!merged.ok) process.exitCode = 1
