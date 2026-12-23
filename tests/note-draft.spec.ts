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
