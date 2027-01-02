import type { Page } from '@playwright/test'
import { clientFor, expect, test } from './fixtures.ts'
import { OTHER_PLAYER_ID, PLAYER_ID, PLAYER_NAME } from './test-profiles.ts'

// «Глазами игрока» (docs/view-as-player.md): the master sees the site as a player does and changes nothing.
// The rights themselves are in supabase/tests/view-as-player.sql.

test.describe.configure({ timeout: 90_000 })

let cleanup: (() => PromiseLike<{ error: unknown }>)[] = []

// Every step runs even if an earlier one fails: a scene left active breaks the next runs
test.afterEach(async () => {
  const errors: unknown[] = []
  for (const step of cleanup.reverse()) {
    const { error } = await step()
    if (error) errors.push(error)
  }
  cleanup = []
  if (errors.length) throw new AggregateError(errors, 'e2e cleanup failed, remove e2e-* rows by hand')
})

const bar = (page: Page) => page.getByTestId('view-as-bar')
const table = (page: Page) => page.getByTestId('table-screen')
const cardOf = (page: Page, id: string) => page.locator(`[data-testid="players-card"][data-profile-id="${id}"]`)
const viewButtonOf = (page: Page, id: string) =>
  page
    .getByTestId('players-cards')
    .locator('> *')
    .filter({ has: cardOf(page, id) })
    .getByTestId('players-view-as')

// The tab may be gone before the click is reported as done: that it has closed is what counts
async function closeBy(view: Page, button: string) {
  await Promise.all([
    view.waitForEvent('close'),
    view
      .getByTestId(button)
      .click()
      .catch((error: unknown) => {
        if (!view.isClosed()) throw error
      }),
  ])
}

async function openFromPlayers(asMaster: Page, id: string): Promise<Page> {
  await asMaster.goto('./#/players')
  const [view] = await Promise.all([asMaster.waitForEvent('popup'), viewButtonOf(asMaster, id).click()])
  await expect(bar(view)).toHaveAttribute('data-profile-id', id)
  await expect(table(view)).toBeVisible()
  return view
}

test('мастер открывает вкладку игрока, меняет игрока и закрывает её, не выходя сам', async ({ asMaster }) => {
  const view = await openFromPlayers(asMaster, PLAYER_ID)
  await expect(view.getByTestId('header-profile')).toHaveText(PLAYER_NAME)
  await expect(view.getByTestId('header-players-link')).toHaveCount(0)
  await expect(view.getByTestId('master-panel-toggle')).toHaveCount(0)
  await expect(view.getByTestId('roll-button')).toBeDisabled()
  await expect(view.getByTestId('character-notes')).toHaveJSProperty('readOnly', true)
  // The player does not look online because of it
  await expect(cardOf(asMaster, PLAYER_ID)).toHaveAttribute('data-status', 'offline')

  await view.getByTestId('header-materials-link').click()
  await view.getByTestId('view-as-select').selectOption(OTHER_PLAYER_ID)
  await expect(bar(view)).toHaveAttribute('data-profile-id', OTHER_PLAYER_ID)
  await expect(view).toHaveURL(/#\/materials$/)
  // An address of the master only
  await view.evaluate(() => (window.location.hash = '#/players'))
  await expect(table(view)).toBeVisible()

  await closeBy(view, 'logout-button')
  await asMaster.reload()
  await expect(cardOf(asMaster, PLAYER_ID)).toBeVisible()

  const second = await openFromPlayers(asMaster, PLAYER_ID)
  await closeBy(second, 'view-as-close')
})

test('чужая сцена не видна, своя появляется сама, на просьбу о броске не ответить', async ({ asMaster }) => {
  await asMaster.goto('./#/table')
  const master = await clientFor(asMaster)
  const title = `e2e-${Date.now()}`
  const { data: locationId, error } = await master.rpc('save_location', {
    p_id: null,
    p_title: title,
    p_description: '',
    p_notes: '',
  })
  if (error) throw error
  cleanup.push(() => master.from('locations').delete().eq('id', locationId))
  const { data: scene, error: sceneError } = await master
    .from('scenes')
    .insert({ title, location_id: locationId, player_ids: [OTHER_PLAYER_ID] })
    .select('id')
    .single()
  if (sceneError) throw sceneError
  cleanup.push(() => master.rpc('delete_scene', { p_scene_id: scene.id }))
  cleanup.push(() => master.rpc('complete_active_scene'))
  await master.rpc('start_scene', { p_scene_id: scene.id }).throwOnError()
  await expect(table(asMaster)).toHaveAttribute('data-scene-state', 'active')

  await asMaster.getByTestId('master-panel-toggle').click()
  const [view] = await Promise.all([
    asMaster.waitForEvent('popup'),
    asMaster.locator(`[data-testid="view-as-player"][data-profile-id="${PLAYER_ID}"]`).click(),
  ])
  await expect(table(view)).toHaveAttribute('data-scene-state', 'waiting')
  await expect(asMaster.getByTestId('scene-title')).toHaveText(title)

  await master.from('scenes').update({ player_ids: null }).eq('id', scene.id).throwOnError()
  await expect(table(view)).toHaveAttribute('data-scene-state', 'active')
  await expect(view.getByTestId('scene-title')).toHaveText(title)

  await master.rpc('request_rolls', { p_profile_ids: [PLAYER_ID], p_label: title, p_stat: undefined }).throwOnError()
  cleanup.push(() => master.from('roll_requests').delete().eq('label', title))
  await expect(view.getByTestId('roll-request-roll')).toBeDisabled()
})

test('сцену из редактора видно глазами игрока до запуска, а на столе ничего не меняется', async ({ asMaster }) => {
  await asMaster.goto('./#/table')
  const master = await clientFor(asMaster)
  const title = `e2e-${Date.now()}`
  const { data: location } = await master.from('locations').insert({ title }).select('id').single().throwOnError()
  cleanup.push(() => master.from('locations').delete().eq('id', location!.id))
  const { data: npcs } = await master
    .from('npcs')
    .insert([
      { name: `${title}-1`, occupation: '' },
      { name: `${title}-2`, occupation: '' },
    ])
    .select('id')
    .throwOnError()
  const npcIds = npcs!.map(({ id }) => id)
  cleanup.push(() => master.from('npcs').delete().in('id', npcIds))
  const { data: scene } = await master
    .from('scenes')
    .insert({ title, location_id: location!.id, scene_line_text: title, player_ids: [PLAYER_ID] })
    .select('id')
    .single()
    .throwOnError()
  const sceneId = scene!.id
  cleanup.push(() => master.rpc('delete_scene', { p_scene_id: sceneId }))
  await master.from('scene_npcs').insert({ scene_id: sceneId, npc_id: npcIds[0] }).throwOnError()
  await master.rpc('set_npc_ambush', { p_scene_id: sceneId, p_npc_id: npcIds[1], p_ambush: true }).throwOnError()

  await asMaster.goto('./#/scene-editor')
  await asMaster.locator(`[data-testid="scene-editor-list-item"][data-entry-id="${sceneId}"]`).click()
  const [view] = await Promise.all([
    asMaster.waitForEvent('popup'),
    asMaster
      .getByTestId('scene-editor-summary')
      .locator(`[data-testid="view-as-player"][data-profile-id="${PLAYER_ID}"]`)
      .click(),
  ])
  await expect(view.getByTestId('view-as-scene')).toBeVisible()
  await expect(table(view)).toHaveAttribute('data-scene-state', 'active')
  await expect(view.getByTestId('scene-title')).toHaveText(title)
  await expect(view.getByTestId('npc-strip-item')).toHaveCount(1)
  await expect(view.locator(`[data-testid="npc-strip-item"][data-npc-id="${npcIds[0]}"]`)).toBeVisible()

  // What is changed in the editor comes by itself
  await master
    .from('scenes')
    .update({ title: `${title}-new` })
    .eq('id', sceneId)
    .throwOnError()
  await expect(view.getByTestId('scene-title')).toHaveText(`${title}-new`)

  // Another player looks at the same scene, and does not play in it
  await view.getByTestId('view-as-select').selectOption(OTHER_PLAYER_ID)
  await expect(bar(view)).toHaveAttribute('data-profile-id', OTHER_PLAYER_ID)
  await expect(table(view)).toHaveAttribute('data-scene-state', 'waiting')

  const { data: state } = await master.from('table_state').select('active_scene_id').single().throwOnError()
  expect(state!.active_scene_id).toBeNull()
  await expect(asMaster.getByTestId('scene-editor-entity-status')).toHaveAttribute('data-entity-status', 'ready')
})

test('непрочитанное остаётся непрочитанным, новое приходит само, ответить нельзя', async ({ asMaster }) => {
  const view = await openFromPlayers(asMaster, PLAYER_ID)
  const master = await clientFor(asMaster)
  const text = `e2e-${Date.now()}`
  const send = async (body: string) => {
    const id = crypto.randomUUID()
    cleanup.push(() => master.rpc('delete_phone_message', { p_id: id }))
    await master
      .rpc('send_phone_message', { p_self: 'anon', p_recipients: [{ id, to: `player:${PLAYER_ID}` }], p_body: body })
      .throwOnError()
    return id
  }
  const writes: string[] = []
  view.on('request', (request) => {
    if (/mark_phone_thread_read|mark_handout_seen/.test(request.url())) writes.push(request.url())
  })

  const first = await send(text)
  await expect(view.getByTestId('character-phone-count')).toBeVisible()
  await view.getByTestId('character-phone-open').click()
  await view.getByTestId('phone-dialog').getByText(text).first().click()
  await expect(view.getByTestId('phone-chat-lock')).toBeVisible()
  const second = await send(`${text} ещё`)
  await expect(view.getByTestId('phone-feed')).toContainText(`${text} ещё`)

  const { data } = await master.from('phone_messages').select('id, read_at').in('id', [first, second]).throwOnError()
  expect(data?.map(({ read_at }) => read_at)).toEqual([null, null])
  expect(writes).toEqual([])
})

test('то, что ждёт отправки в этом браузере, не показывается и не отправляется', async ({ asMaster }) => {
  await asMaster.goto('./#/table')
  const note = `questroom.note.${PLAYER_ID}.card.character:${PLAYER_ID}`
  const roll = `questroom.roll.${PLAYER_ID}.00000000-0000-4000-8000-00000000000e`
  await asMaster.evaluate(
    ([noteKey, rollKey]) => {
      localStorage.setItem(noteKey, JSON.stringify({ value: 'e2e черновик', known: [''] }))
      const waiting = { id: rollKey.split('.').at(-1), createdAt: new Date().toISOString(), value: 20, label: null }
      localStorage.setItem(rollKey, JSON.stringify({ ...waiting, requestId: null, sceneId: null }))
    },
    [note, roll],
  )
  const view = await openFromPlayers(asMaster, PLAYER_ID)
  await expect(view.getByTestId('character-notes')).toHaveAttribute('aria-busy', 'false')
  await expect(view.getByTestId('character-notes')).not.toHaveValue('e2e черновик')
  await expect(view.locator('[data-roll-id="00000000-0000-4000-8000-00000000000e"]')).toHaveCount(0)
  const kept = await view.evaluate((keys) => keys.map((key) => localStorage.getItem(key) !== null), [note, roll])
  expect(kept).toEqual([true, true])
})

test('игроку такой адрес открывает его собственный сайт', async ({ asPlayer }) => {
  await asPlayer.goto(`./?view-as=${OTHER_PLAYER_ID}#/table`)
  await expect(table(asPlayer)).toBeVisible()
  await expect(asPlayer).not.toHaveURL(/view-as/)
  await expect(asPlayer.getByTestId('header-profile')).toHaveText(PLAYER_NAME)
  await expect(bar(asPlayer)).toHaveCount(0)
})

test('без игрока или без миграции вместо сайта стоит сообщение', async ({ asMaster }) => {
  const notice = asMaster.getByTestId('view-as-notice')
  await asMaster.goto('./?view-as=nobody_here#/table')
  await expect(notice).toHaveAttribute('data-problem', 'no-player')
  await expect(table(asMaster)).toHaveCount(0)
  await expect(bar(asMaster)).toHaveCount(0)
  await asMaster.setViewportSize({ width: 390, height: 780 })
  await expect.poll(async () => (await notice.boundingBox())!.width).toBeLessThan(390)
  await asMaster.setViewportSize({ width: 1280, height: 800 })

  // A database without the migration answers as to the master
  await asMaster.route('**/rest/v1/rpc/current_profile_id', (route) => route.fulfill({ json: 'master' }))
  await asMaster.goto(`./?view-as=${PLAYER_ID}#/table`)
  await expect(notice).toHaveAttribute('data-problem', 'not-applied')
  await expect(table(asMaster)).toHaveCount(0)

  await asMaster.getByTestId('view-as-notice-close').click()
  await expect(asMaster).not.toHaveURL(/view-as/)
  await expect(table(asMaster)).toBeVisible()
})

test('игрока убрали во время просмотра: вместо его стола сообщение', async ({ asMaster }) => {
  const view = await openFromPlayers(asMaster, PLAYER_ID)
  // The list of the server as it would be after «Убрать из игры»
  await view.route('**/rest/v1/profiles?*', async (route) => {
    const response = await route.fetch()
    const list = (await response.json()) as { id: string; archived_at: string | null }[]
    const json = list.map((row) => (row.id === PLAYER_ID ? { ...row, archived_at: new Date().toISOString() } : row))
    await route.fulfill({ response, json })
  })
  await view.evaluate(() => window.dispatchEvent(new Event('offline')))
  await expect(view.getByTestId('view-as-notice')).toHaveAttribute('data-problem', 'no-player')
  await expect(table(view)).toHaveCount(0)
})

test('на смартфоне плашка остаётся над видом игрока', async ({ asMaster }) => {
  await asMaster.goto('./#/table')
  await expect(table(asMaster)).toBeVisible()
  await asMaster.setViewportSize({ width: 390, height: 780 })
  await asMaster.goto(`./?view-as=${PLAYER_ID}#/table`)
  await expect(asMaster.getByTestId('compact-player')).toBeVisible()
  const barBox = (await bar(asMaster).boundingBox())!
  const layout = (await asMaster.getByTestId('compact-layout').boundingBox())!
  expect(layout.y).toBe(barBox.height)
  expect(layout.y + layout.height).toBe(780)
})
