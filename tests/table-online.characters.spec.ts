import { createClient } from '@supabase/supabase-js'
import { test, expect } from './fixtures.ts'
import type { Database } from '../src/lib/supabase/database.types.ts'

// The catalog against the test database: a section opened by its address gets changes without a reload.
// The e2e NPC is deleted at the end, so the test project stays as it was.
test.describe.configure({ timeout: 90_000 })

// In a hook: after a timeout Playwright still runs it, unlike a finally block
let removeNpc: (() => Promise<void>) | null = null
test.afterEach(async () => {
  await removeNpc?.()
  removeNpc = null
})

test('Каталог, открытый по прямой ссылке, сам показывает нового NPC, его правку и удаление', async ({ asPlayer }) => {
  // Without the wait the first read could show the NPC and hide a dead subscription
  const listening = new Promise<string>((resolve) => {
    asPlayer.on('websocket', (socket) => {
      // Vite has a socket of its own
      if (!socket.url().includes('/realtime/')) return
      socket.on('framereceived', ({ payload }) => {
        const [, , topic, event, body] = JSON.parse(String(payload)) as [
          string | null,
          string | null,
          string,
          string,
          { status: string },
        ]
        if (topic.startsWith('realtime:character-catalog') && event === 'system') resolve(body.status)
      })
    })
  })
  await asPlayer.goto('./#/characters')
  await expect(asPlayer.getByTestId('character-card').first()).toBeVisible()
  expect(await listening).toBe('ok')

  const master = createClient<Database>(process.env.VITE_SUPABASE_URL!, process.env.VITE_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false },
  })
  const { data: profile } = await master.from('profiles').select('email').eq('id', 'master').single()
  const signedIn = await master.auth.signInWithPassword({
    email: profile!.email,
    password: process.env.TEST_PASSWORD_MASTER!,
  })
  if (signedIn.error) throw signedIn.error

  const { data: npc, error } = await master
    .from('npcs')
    .insert({ name: `e2e-${Date.now()}-npc`, occupation: 'e2e' })
    .select('id')
    .single()
  if (error) throw error
  const remove = async () => {
    const { error } = await master.from('npcs').delete().eq('id', npc.id)
    if (error) throw error
  }
  removeNpc = remove

  const dossier = await master.from('character_dossiers').select('id').eq('npc_id', npc.id).single()
  if (dossier.error) throw dossier.error
  const card = asPlayer.locator(`[data-testid="character-card"][data-character-id="${dossier.data.id}"]`)
  await expect(card).toBeVisible()

  const newName = `e2e-${Date.now()}-renamed`
  const renamed = await master.from('npcs').update({ name: newName }).eq('id', npc.id)
  if (renamed.error) throw renamed.error
  await expect(card).toContainText(newName)

  await remove()
  removeNpc = null
  await expect(card).toHaveCount(0)
})
