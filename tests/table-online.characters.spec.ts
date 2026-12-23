import type { Page } from '@playwright/test'
import { clientFor, test, expect } from './fixtures.ts'
import { PLAYER_ID } from './test-profiles.ts'

// The catalog against the test database: an open section gets changes without a reload.
// The e2e NPC is deleted at the end, so the test project stays as it was.
test.describe.configure({ timeout: 90_000 })

// In a hook: after a timeout Playwright still runs it, unlike a finally block
let removeNpc: (() => Promise<void>) | null = null
test.afterEach(async () => {
  await removeNpc?.()
  removeNpc = null
})

// Answers of the server to the catalog subscriptions, in order: «ok» means it listens to the table.
// Without waiting for it the first read could show the change and hide a dead subscription.
function watchSubscriptions(page: Page) {
  const statuses: string[] = []
  page.on('websocket', (socket) => {
    // Vite has a socket of its own
    if (!socket.url().includes('/realtime/')) return
    socket.on('framereceived', ({ payload }) => {
      const [, , topic, event, body] = JSON.parse(String(payload)) as [
        string | null,
        string | null,
        string,
        string,
        { extension?: string; status: string },
      ]
      if (topic.startsWith('realtime:character-catalog') && event === 'system' && body.extension === 'postgres_changes')
        statuses.push(body.status)
    })
  })
  return statuses
}

async function createNpc(asMaster: Page) {
  await asMaster.goto('./#/scene-editor')
  const master = await clientFor(asMaster)
  const npc = await master
    .from('npcs')
    .insert({ name: `e2e-${Date.now()}-npc`, occupation: 'e2e' })
    .select('id')
    .single()
  if (npc.error) throw npc.error
  const remove = async () => {
    const { error } = await master.from('npcs').delete().eq('id', npc.data.id)
    if (error) throw error
  }
  removeNpc = remove
  const dossier = await master.from('character_dossiers').select('id').eq('npc_id', npc.data.id).single()
  if (dossier.error) throw dossier.error
  return { master, npcId: npc.data.id, dossierId: dossier.data.id, remove }
}

const cardOf = (page: Page, dossierId: string) =>
  page.locator(`[data-testid="character-card"][data-character-id="${dossierId}"]`)

test('Каталог, открытый по прямой ссылке, сам показывает нового NPC, правку, тайну и удаление', async ({
  asMaster,
  asPlayer,
}) => {
  const subscriptions = watchSubscriptions(asPlayer)
  await asPlayer.goto('./#/characters')
  await expect(asPlayer.getByTestId('character-card').first()).toBeVisible()
  await expect.poll(() => subscriptions).toEqual(['ok'])

  const { master, npcId, dossierId, remove } = await createNpc(asMaster)
  const card = cardOf(asPlayer, dossierId)
  // A new NPC is hidden until the master opens the dossier
  await asMaster.goto('./#/characters')
  await expect(cardOf(asMaster, dossierId)).toHaveAttribute('data-revealed', 'false')
  await expect(card).toHaveCount(0)
  await cardOf(asMaster, dossierId).click()
  await asMaster.getByTestId('character-reveal').click()
  await expect(card).toBeVisible()

  const name = `e2e-${Date.now()}-renamed`
  const renamed = await master.from('npcs').update({ name }).eq('id', npcId)
  if (renamed.error) throw renamed.error
  await expect(card).toContainText(name)

  await card.click()
  await expect(asPlayer.getByTestId('character-dossier')).toBeVisible()
  const secret = `e2e тайна ${Date.now()}`
  const opened = await master.rpc('save_character_dossier', {
    payload: {
      id: dossierId,
      name,
      alias: '',
      occupation: 'e2e',
      portrait_path: null,
      role_description: '',
      age: '',
      status: 'alive',
      biography: '',
      relations: [],
      original_secrets: [],
      secrets: [{ body: secret, visibility: 'selected', readers: [PLAYER_ID] }],
    },
  })
  if (opened.error) throw opened.error
  await expect(asPlayer.getByTestId('character-dossier')).toContainText(secret)

  await remove()
  removeNpc = null
  await expect(card).toHaveCount(0)
})

test('Каталог обновляется сам, если быстро уйти из раздела и вернуться', async ({ asMaster, asPlayer }) => {
  const subscriptions = watchSubscriptions(asPlayer)
  await asPlayer.goto('./#/characters')
  await expect.poll(() => subscriptions).toEqual(['ok'])

  // Back before the server has answered that the first channel is closed
  await asPlayer.evaluate(async () => {
    const left = new Promise((resolve) => addEventListener('hashchange', resolve, { once: true }))
    location.hash = '#/table'
    await left
    await new Promise((resolve) => setTimeout(resolve))
    location.hash = '#/characters'
  })
  await expect.poll(() => subscriptions).toEqual(['ok', 'ok'])

  const { master, npcId, dossierId } = await createNpc(asMaster)
  const opened = await master.from('npcs').update({ revealed: true }).eq('id', npcId)
  if (opened.error) throw opened.error
  await expect(cardOf(asPlayer, dossierId)).toBeVisible()
})
