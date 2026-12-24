import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Browser, Page } from '@playwright/test'
import type { Database } from '../src/lib/supabase/database.types.ts'
import { clientFor, test, expect } from './fixtures.ts'
import { OTHER_PLAYER_ID, PLAYER_ID } from './test-profiles.ts'

// «Находки» during the game (docs/finds.md, sections 6 and 8): the notification, the showing on the table, the tab
// of the master panel and «Вещи» (section 7). Every test makes its own e2e-* rows and removes them.

type Client = SupabaseClient<Database>

test.describe.configure({ timeout: 90_000 })

let cleanup: (() => Promise<void>)[] = []

test.afterEach(async () => {
  const steps = cleanup.reverse()
  cleanup = []
  for (const step of steps) await step()
})

async function must<T>(query: PromiseLike<{ data: T; error: unknown }>): Promise<NonNullable<T>> {
  const { data, error } = await query
  if (error) throw error
  if (data === null || data === undefined) throw new Error('Supabase returned no data')
  return data
}

async function run(query: PromiseLike<{ error: unknown }>) {
  const { error } = await query
  if (error) throw error
}

async function addHandout(master: Client, name: string) {
  const id = crypto.randomUUID()
  await run(
    master.rpc('save_handout', {
      p_id: id,
      p_title: `e2e-${Date.now()}-${name}`,
      p_body: `Текст ${name}`,
      p_image_path: null,
      p_image_caption: null,
      p_notes: '',
      p_is_new: true,
    }),
  )
  cleanup.push(async () => {
    const { data } = await master.from('handouts').select('id').eq('id', id)
    if (data?.length) await run(master.rpc('delete_handout', { p_id: id }))
  })
  return id
}

const openTo = (master: Client, id: string, profileIds: string[]) =>
  run(master.rpc('set_handout_access', { p_handout_id: id, p_profile_ids: profileIds }))

// An active scene with one visible photo
async function startScene(master: Client) {
  const prefix = `e2e-${Date.now()}-`
  const location = await must(
    master
      .from('locations')
      .insert({ title: `${prefix}location` })
      .select('id')
      .single(),
  )
  cleanup.push(() => run(master.from('locations').delete().eq('id', location.id)))
  const scene = await must(
    master
      .from('scenes')
      .insert({ location_id: location.id, title: `${prefix}scene` })
      .select('id')
      .single(),
  )
  cleanup.push(async () => {
    const { data } = await master.from('scenes').select('status').eq('id', scene.id).maybeSingle()
    if (data?.status === 'active') await run(master.rpc('complete_active_scene'))
    await run(master.rpc('delete_scene', { p_scene_id: scene.id }))
  })
  const photo = await must(
    master
      .from('scene_photos')
      .insert({ scene_id: scene.id, storage_path: `scenes/${scene.id}/e2e.webp`, caption: `${prefix}photo` })
      .select('id')
      .single(),
  )
  await run(master.rpc('start_scene', { p_scene_id: scene.id }))
  return photo.id
}

const notification = (page: Page) => page.getByTestId('handout-notification')
const viewerOf = (page: Page, id: string) => page.locator(`[data-testid="handout-viewer"][data-handout-id="${id}"]`)
const rowOf = (page: Page, id: string) => page.locator(`[data-testid="table-handouts-row"][data-handout-id="${id}"]`)

test('уведомление о находке открывает её поверх раздела и пропадает на втором устройстве', async ({
  asMaster,
  asPlayer,
}) => {
  await asMaster.goto('./#/materials')
  await asPlayer.goto('./#/characters')
  const second = await asPlayer.context().newPage()
  await second.goto('./#/materials')
  const master = await clientFor(asMaster)
  const note = await addHandout(master, 'one')
  await openTo(master, note, [PLAYER_ID])

  await expect(notification(asPlayer)).toHaveAttribute('data-count', '1')
  await expect(notification(second)).toBeVisible()
  await expect(second.getByTestId('materials-tab-handouts')).toContainText('1')
  await expect(notification(asMaster)).toHaveCount(0)

  await asPlayer.getByTestId('handout-notification-open').click()
  await expect(asPlayer.getByTestId('handout-dialog').getByTestId('materials-handout-body')).toHaveText('Текст one')
  await expect(notification(second)).toHaveCount(0)
  await asPlayer.keyboard.press('Escape')
  await expect(asPlayer.getByTestId('handout-dialog')).toHaveCount(0)
  await expect(asPlayer).toHaveURL(/characters/)
  await expect(notification(asPlayer)).toHaveCount(0)

  // Closed and opened once more: new again
  await openTo(master, note, [])
  await openTo(master, note, [PLAYER_ID])
  await expect(notification(asPlayer)).toBeVisible()
  await asPlayer.getByTestId('handout-notification-hide').click()
  await expect(notification(asPlayer)).toHaveCount(0)
})

test('несколько новых находок открываются списком, закрытая мастером пропадает из него', async ({
  asMaster,
  asPlayer,
}) => {
  await asMaster.goto('./#/materials')
  await asPlayer.goto('./#/characters')
  const master = await clientFor(asMaster)
  const first = await addHandout(master, 'one')
  const other = await addHandout(master, 'two')
  await openTo(master, first, [PLAYER_ID])
  await run(master.rpc('set_handout_owner', { p_handout_id: other, p_profile_id: PLAYER_ID }))

  await expect(notification(asPlayer)).toHaveAttribute('data-count', '2')
  await asPlayer.getByTestId('handout-notification-open').click()
  const dialog = asPlayer.getByTestId('handout-dialog')
  const cards = dialog.getByTestId('handout-dialog-card')
  await expect(cards).toHaveCount(2)
  await dialog.locator(`[data-handout-id="${other}"]`).click()
  await expect(dialog.getByTestId('handout-dialog-tag')).toBeVisible()
  // Back to the same list, though one of the two is no longer new
  await asPlayer.keyboard.press('Escape')
  await expect(cards).toHaveCount(2)
  await openTo(master, first, [])
  await expect(cards).toHaveCount(1)
  await run(master.rpc('set_handout_owner', { p_handout_id: other, p_profile_id: null }))
  await expect(dialog).toHaveCount(0)
})

test('показ на столе открывает находку у всех, меняется местами с фото и кончается вместе со сценой', async ({
  asMaster,
  asPlayer,
}) => {
  await Promise.all([asMaster.goto('./#/table'), asPlayer.goto('./#/table')])
  const master = await clientFor(asMaster)
  const player = await clientFor(asPlayer)
  const note = await addHandout(master, 'letter')
  const photoId = await startScene(master)
  await asMaster.getByTestId('master-panel-toggle').click()
  await asMaster.locator('[data-testid="master-panel-tab"][data-tab="handouts"]').click()
  const row = rowOf(asMaster, note)
  await expect(row).toHaveAttribute('data-seen', 'false')
  await row.click()
  await asMaster.getByTestId('table-handouts-show').click()

  await expect(viewerOf(asPlayer, note).getByTestId('table-handout-body')).toHaveText('Текст letter')
  await expect(viewerOf(asMaster, note)).toBeVisible()
  await expect(row).toHaveAttribute('data-shown', 'true')
  // Seen on the table: no longer new, and no notification
  await expect(row).toHaveAttribute('data-seen', 'true')
  await expect(notification(asPlayer)).toHaveCount(0)
  await expect(asPlayer.getByTestId('handout-hide-everyone')).toHaveCount(0)
  expect((await player.rpc('show_handout_on_table', { p_handout_id: note })).error).not.toBeNull()

  // Closing is personal
  await asPlayer.getByTestId('handout-viewer-close').click()
  await expect(asPlayer.getByTestId('map-view')).toBeVisible()
  await expect(viewerOf(asMaster, note)).toBeVisible()
  await expect(row).toHaveAttribute('data-shown', 'true')

  await run(master.rpc('show_scene_photo', { p_photo_id: photoId }))
  await expect(asPlayer.getByTestId('photo-viewer')).toBeVisible()
  await expect(row).toHaveAttribute('data-shown', 'false')
  await asMaster.getByTestId('table-handouts-show').click()
  await expect(viewerOf(asPlayer, note)).toBeVisible()
  await expect(asPlayer.getByTestId('photo-viewer')).toHaveCount(0)

  await asMaster.getByTestId('table-handouts-show').click()
  await expect(asPlayer.getByTestId('handout-viewer')).toHaveCount(0)
  await expect(asMaster.getByTestId('handout-viewer')).toHaveCount(0)

  await asMaster.getByTestId('table-handouts-show').click()
  await expect(viewerOf(asPlayer, note)).toBeVisible()
  // Closed to this player only: the map comes back here
  await openTo(master, note, [])
  await expect(asPlayer.getByTestId('handout-viewer')).toHaveCount(0)
  await expect(row).toHaveAttribute('data-shown', 'false')
  await asMaster.getByTestId('table-handouts-show').click()
  await expect(viewerOf(asPlayer, note)).toBeVisible()
  await run(master.rpc('complete_active_scene'))
  await expect(asPlayer.getByTestId('table-screen')).toHaveAttribute('data-scene-state', 'waiting')
  await expect(asPlayer.getByTestId('handout-viewer')).toHaveCount(0)
})

test('на вкладке панели мастер открывает, даёт и забирает находку и переходит в «Материалы»', async ({
  asMaster,
  asPlayer,
}) => {
  await Promise.all([asMaster.goto('./#/table'), asPlayer.goto('./#/characters')])
  const master = await clientFor(asMaster)
  const note = await addHandout(master, 'panel')
  await startScene(master)
  await asMaster.getByTestId('master-panel-toggle').click()
  await asMaster.locator('[data-testid="master-panel-tab"][data-tab="handouts"]').click()
  await rowOf(asMaster, note).click()

  await asMaster.getByTestId('table-handouts-readers').click()
  await asMaster.keyboard.press('Escape')
  await expect(asMaster.getByTestId('materials-recipients')).toHaveCount(0)
  await expect(asMaster.getByTestId('master-panel')).toBeVisible()
  await asMaster.getByTestId('table-handouts-readers').click()
  await asMaster.locator(`[data-testid="materials-recipient"][data-profile-id="${PLAYER_ID}"]`).click()
  await asMaster.getByTestId('materials-recipients-save').click()
  await expect(notification(asPlayer)).toBeVisible()

  await asMaster.getByTestId('table-handouts-owner').click()
  await asMaster.locator(`[data-testid="materials-recipient"][data-profile-id="${PLAYER_ID}"]`).click()
  await asMaster.getByTestId('materials-recipients-save').click()
  const ownerOf = async () =>
    (await must(master.from('handouts').select('handout_owners(profile_id)').eq('id', note).single())).handout_owners
      ?.profile_id ?? null
  await expect.poll(ownerOf).toBe(PLAYER_ID)
  await expect(asMaster.getByTestId('table-handouts-owner')).toBeEnabled()
  await asMaster.getByTestId('table-handouts-owner').click()
  await expect.poll(ownerOf).toBe(null)

  await asMaster.getByTestId('table-handouts-create').click()
  await expect(asMaster.getByTestId('materials-screen')).toHaveAttribute('data-tab', 'handouts')
})

test('в «Материалах» кнопка показа ждёт сцену', async ({ asMaster, asPlayer }) => {
  await asMaster.goto('./#/materials')
  await asPlayer.goto('./#/table')
  const master = await clientFor(asMaster)
  const note = await addHandout(master, 'button')
  await asMaster.getByTestId('materials-tab-handouts').click()
  await asMaster.locator('[data-testid="materials-card"]').filter({ hasText: '-button' }).click()
  const toggle = asMaster.getByTestId('materials-show-toggle')
  await expect(toggle).toHaveAttribute('aria-disabled', 'true')
  await startScene(master)
  await expect(toggle).toHaveAttribute('aria-disabled', 'false')
  await toggle.click()
  await expect(asMaster.getByTestId('materials-show')).toHaveAttribute('data-lit', 'true')
  await expect(viewerOf(asPlayer, note)).toBeVisible()
  await toggle.click()
  await expect(asPlayer.getByTestId('handout-viewer')).toHaveCount(0)
})

// The settings have a password of one player for sure; `npm run test:local` gives it for all of them
const otherPassword = process.env[`TEST_PASSWORD_${OTHER_PLAYER_ID?.toUpperCase()}`]

async function openAsOther(browser: Browser, page: Page): Promise<Page> {
  const { data: profile } = await (
    await clientFor(page)
  )
    .from('profiles')
    .select('email')
    .eq('id', OTHER_PLAYER_ID)
    .single()
  const client = createClient<Database>(process.env.VITE_SUPABASE_URL!, process.env.VITE_SUPABASE_PUBLISHABLE_KEY!)
  const { data, error } = await client.auth.signInWithPassword({ email: profile!.email, password: otherPassword! })
  if (error) throw error
  const key = await page.evaluate(() => Object.keys(localStorage).find((name) => name.endsWith('-auth-token'))!)
  const context = await browser.newContext()
  cleanup.push(() => context.close())
  await context.addInitScript(([name, session]) => localStorage.setItem(name, session), [
    key,
    JSON.stringify(data.session),
  ] as const)
  const other = await context.newPage()
  await other.goto('./#/characters')
  return other
}

const cardOf = (page: Page, id: string) => page.locator(`[data-testid="handout-dialog-card"][data-handout-id="${id}"]`)

test('вещь игрок показывает другому, скрывает и передаёт, мастер забирает', async ({ browser, asMaster, asPlayer }) => {
  test.skip(!otherPassword, 'needs a password of the second player')
  await asMaster.goto('./#/table')
  await asPlayer.goto('./#/table')
  const other = await openAsOther(browser, asPlayer)
  const master = await clientFor(asMaster)
  const key = await addHandout(master, 'key')
  await run(master.rpc('set_handout_owner', { p_handout_id: key, p_profile_id: PLAYER_ID }))

  await expect(asPlayer.getByTestId('character-things-count')).toHaveText('1')
  await asPlayer.getByTestId('character-things-open').click()
  await cardOf(asPlayer, key).click()
  await asPlayer.getByTestId('handout-show').click()
  const save = asPlayer.getByTestId('materials-recipients-save')
  await expect(save).toBeDisabled()
  await expect(asPlayer.locator(`[data-testid="materials-recipient"][data-profile-id="${PLAYER_ID}"]`)).toHaveCount(0)
  await asPlayer.locator(`[data-testid="materials-recipient"][data-profile-id="${OTHER_PLAYER_ID}"]`).click()
  await save.click()
  await expect(asPlayer.getByTestId('handout-viewers')).toBeVisible()

  await expect(notification(other)).toBeVisible()
  await other.getByTestId('handout-notification-open').click()
  await expect(other.getByTestId('materials-handout-body')).toHaveText('Текст key')
  await expect(other.getByTestId('handout-dialog-tag')).toBeVisible()
  await expect(other.getByTestId('handout-owner-actions')).toHaveCount(0)
  await asPlayer.getByTestId('handout-stop-show').click()
  await expect(other.getByTestId('handout-dialog')).toHaveCount(0)

  // Passed on by the second press: gone here, new there
  await asPlayer.getByTestId('handout-pass').click()
  await asPlayer.locator(`[data-testid="materials-recipient"][data-profile-id="${OTHER_PLAYER_ID}"]`).click()
  await save.click()
  await expect(notification(other)).toHaveCount(0)
  await save.click()
  await expect(notification(other)).toBeVisible()
  await expect(asPlayer.getByTestId('handout-dialog-empty')).toBeVisible()
  await asPlayer.keyboard.press('Escape')
  await expect(asPlayer.getByTestId('handout-dialog')).toHaveCount(0)

  await asMaster.locator(`[data-testid="character-tab"][data-profile-id="${OTHER_PLAYER_ID}"]`).click()
  await asMaster.getByTestId('character-things-open').click()
  await cardOf(asMaster, key).click()
  await expect(asMaster.getByTestId('handout-show')).toHaveCount(0)
  await asMaster.getByTestId('handout-take').click()
  await expect(asMaster.getByTestId('handout-dialog-empty')).toBeVisible()
  await expect(notification(other)).toHaveCount(0)
})

test('Esc в вещах закрывает выбор, потом вещь, потом окно', async ({ asMaster, asPlayer }) => {
  await asMaster.goto('./#/table')
  await asPlayer.goto('./#/table')
  const master = await clientFor(asMaster)
  const key = await addHandout(master, 'esc')
  await run(master.rpc('set_handout_owner', { p_handout_id: key, p_profile_id: PLAYER_ID }))
  await asPlayer.getByTestId('character-things-open').click()
  await cardOf(asPlayer, key).click()
  await asPlayer.getByTestId('handout-pass').click()
  await asPlayer.keyboard.press('Escape')
  await expect(asPlayer.getByTestId('materials-recipients')).toHaveCount(0)
  await expect(asPlayer.getByTestId('handout-owner-actions')).toBeVisible()
  await asPlayer.keyboard.press('Escape')
  await expect(cardOf(asPlayer, key)).toBeVisible()
  await asPlayer.keyboard.press('Escape')
  await expect(asPlayer.getByTestId('handout-dialog')).toHaveCount(0)
})
