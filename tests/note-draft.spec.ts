// NoteDraft save order and retry without a browser
import { test, expect } from '@playwright/test'

// ponytail: the Svelte compiler is not run here, so the $state rune is a plain value
;(globalThis as { $state?: unknown }).$state = (value: unknown) => value
const { NoteDraft } = await import('../src/lib/features/table/note-draft.svelte.ts')

test('сохранения идут по очереди: старый текст не ложится поверх нового', async () => {
  const saved: string[] = []
  let releaseFirst = () => {}
  const draft = new NoteDraft(
    async (key, value) => {
      if (value === 'a') await new Promise<void>((resolve) => (releaseFirst = resolve))
      saved.push(`${key}=${value}`)
    },
    () => {},
  )
  draft.sync('player_1', '')
  draft.input('a')
  const first = draft.flush()
  // Let the first save start with 'a' and hang
  await new Promise((resolve) => setTimeout(resolve))
  draft.input('ab')
  const second = draft.flush()
  releaseFirst()
  await Promise.all([first, second])
  expect(saved).toEqual(['player_1=a', 'player_1=ab'])
})

test('текст записи, с которой ушли, сохраняется повторно после ошибки', async () => {
  const saved: string[] = []
  let offline = true
  const draft = new NoteDraft(
    async (key, value) => {
      if (offline) throw new Error('offline')
      saved.push(`${key}=${value}`)
    },
    () => {},
  )
  draft.sync('npc:1', '')
  draft.input('заметка')
  draft.sync('npc:2', 'другая')
  await draft.flush()
  expect(saved).toEqual([])

  // Back on the first NPC the unsaved text is shown instead of the server's
  draft.sync('npc:1', '')
  expect(draft.value).toBe('заметка')

  offline = false
  await draft.flush()
  expect(saved).toEqual(['npc:1=заметка'])
})

test('отметка «Сохранено» только у записи на экране и до следующей правки', async () => {
  const draft = new NoteDraft(
    async () => {},
    () => {},
  )
  draft.sync('npc:1', '')
  draft.input('заметка')
  expect(draft.saved.visible).toBe(false)
  await draft.flush()
  expect(draft.saved.visible).toBe(true)
  draft.input('заметка дальше')
  expect(draft.saved.visible).toBe(false)

  // The text of the first record is saved after its field has gone
  draft.sync('npc:2', '')
  await draft.flush()
  expect(draft.saved.visible).toBe(false)
})

test('забытый текст завершённой записи не мешает сохранить следующую', async () => {
  const saved: string[] = []
  const errors: unknown[] = []
  let refuse = () => {}
  const draft = new NoteDraft(
    async (key, value) => {
      if (key === 'scene:1') await new Promise<void>((_, reject) => (refuse = () => reject(new Error('forbidden'))))
      saved.push(`${key}=${value}`)
    },
    (error) => errors.push(error),
  )
  draft.sync('scene:1', '')
  draft.input('старая')
  const running = draft.flush()
  await new Promise((resolve) => setTimeout(resolve))
  draft.keepOnly('scene:2')
  draft.sync('scene:2', '')
  draft.input('новая')
  refuse()
  expect(await running).toBe(true)
  expect(await draft.flush()).toBe(true)
  expect(saved).toEqual(['scene:2=новая'])
  expect(errors).toEqual([])
})
