import type { SupabaseClient } from '@supabase/supabase-js'
import type { Page } from '@playwright/test'
import type { Database } from '../src/lib/supabase/database.types.ts'
import { clientFor, test, expect } from './fixtures.ts'
import { OTHER_PLAYER_ID, PLAYER_ID } from './test-profiles.ts'

// «Находки» (docs/finds.md): the master opens and gives handouts, the player's open page follows by itself.
// Every test makes its own e2e-* rows and removes them.

test.describe.configure({ timeout: 90_000 })

let cleanup: (() => Promise<void>)[] = []

test.afterEach(async () => {
  const steps = cleanup
  cleanup = []
  for (const step of steps) await step()
})

function removeHandouts(client: SupabaseClient<Database>, prefix: string) {
  cleanup.push(async () => {
    const { data, error } = await client.from('handouts').select('id, image_path').like('title', `${prefix}%`)
    if (error) throw error
    for (const { id, image_path: path } of data) {
      const removed = await client.rpc('delete_handout', { p_id: id })
      if (removed.error) throw removed.error
      if (path) await client.storage.from('handout-images').remove([path])
    }
  })
}

async function drawImage(page: Page, color: string) {
  const bytes = await page.evaluate(async (fill) => {
    const canvas = document.createElement('canvas')
    canvas.width = 900
    canvas.height = 600
    const context = canvas.getContext('2d')!
    context.fillStyle = fill
    context.fillRect(0, 0, 900, 600)
    context.fillStyle = 'slategray'
    for (let x = 0; x < 9; x += 1) for (let y = x % 2; y < 6; y += 2) context.fillRect(x * 100, y * 100, 60, 60)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.6))
    return [...new Uint8Array(await blob!.arrayBuffer())]
  }, color)
  return { name: 'e2e.webp', mimeType: 'image/webp', buffer: Buffer.from(bytes) }
}

const card = (page: Page, title: string) => page.getByTestId('materials-card').filter({ hasText: title })
const recipient = (page: Page, id: string) =>
  page.locator(`[data-testid="materials-recipient"][data-profile-id="${id}"]`)

async function openTab(...pages: Page[]) {
  for (const page of pages) {
    await page.goto('./#/materials')
    await page.getByTestId('materials-tab-handouts').click()
  }
}

async function addText(page: Page, title: string, body: string) {
  await page.getByTestId('materials-add').click()
  await expect(page.getByTestId('materials-save')).toBeDisabled()
  await page.getByTestId('materials-title-input').fill(title)
  await expect(page.getByTestId('materials-save')).toBeDisabled()
  await page.getByTestId('materials-body-input').fill(body)
  await page.getByTestId('materials-notes-input').fill('Секрет мастера')
  await page.getByTestId('materials-save').click()
  await expect(page.getByTestId('materials-save')).toHaveAttribute('data-save-state', 'saved')
  await page.getByTestId('materials-cancel').click()
  await expect(page.getByTestId('materials-view-title')).toHaveText(title)
}

test('записку игрок видит как новую после открытия и теряет сразу после закрытия', async ({ asMaster, asPlayer }) => {
  await openTab(asMaster, asPlayer)
  const master = await clientFor(asMaster)
  const player = await clientFor(asPlayer)
  const title = `e2e-${Date.now()}-note`
  removeHandouts(master, title)
  await addText(asMaster, title, 'Строка 1\nСтрока 2')
  await expect(asMaster.getByTestId('materials-notes')).toHaveText('Секрет мастера')
  await expect(card(asPlayer, title)).toHaveCount(0)
  expect((await player.from('handouts').select('id').eq('title', title)).data).toEqual([])

  await asMaster.getByTestId('materials-access-toggle').click()
  await expect(recipient(asMaster, 'all').locator('input')).toBeFocused()
  await recipient(asMaster, PLAYER_ID).click()
  await asMaster.getByTestId('materials-recipients-save').click()
  await expect(asMaster.getByTestId('materials-recipients')).toHaveCount(0)
  await expect(asMaster.getByTestId('materials-access')).toHaveAttribute('data-lit', 'true')
  await expect(asMaster.getByTestId('materials-access-toggle')).toBeFocused()

  await expect(card(asPlayer, title).getByTestId('materials-card-new')).toBeVisible()
  await card(asPlayer, title).click()
  await expect(asPlayer.getByTestId('materials-handout-body')).toHaveText('Строка 1\nСтрока 2')
  await expect(asPlayer.getByTestId('materials-notes')).toHaveCount(0)
  await expect(asPlayer.getByTestId('materials-access')).toHaveCount(0)
  await asPlayer.getByTestId('materials-close').click()
  await expect(card(asPlayer, title)).toBeVisible()
  await expect(card(asPlayer, title).getByTestId('materials-card-new')).toHaveCount(0)

  // Closed while the player reads it
  await card(asPlayer, title).click()
  await asMaster.getByTestId('materials-access-toggle').click()
  await recipient(asMaster, PLAYER_ID).click()
  await asMaster.getByTestId('materials-recipients-save').click()
  await expect(asPlayer.getByTestId('materials-view')).toHaveCount(0)
  await expect(card(asPlayer, title)).toHaveCount(0)
})

test('вещь с картинкой мастер даёт игроку, меняет на текст и забирает', async ({ asMaster, asPlayer }) => {
  await openTab(asMaster, asPlayer)
  const master = await clientFor(asMaster)
  const title = `e2e-${Date.now()}-key`
  removeHandouts(master, title)
  await asMaster.getByTestId('materials-add').click()
  await asMaster.getByTestId('materials-title-input').fill(title)
  await asMaster.getByTestId('materials-kind-picture').click()
  await asMaster.getByTestId('materials-image-upload-input').setInputFiles(await drawImage(asMaster, 'darkslategray'))
  await expect(asMaster.getByTestId('materials-handout-preview').locator('img')).toBeVisible()
  await asMaster.getByTestId('materials-caption-input').fill('Подпись')
  await asMaster.getByTestId('materials-save').click()
  await expect(asMaster.getByTestId('materials-save')).toHaveAttribute('data-save-state', 'saved')
  await asMaster.getByTestId('materials-cancel').click()
  await expect(asMaster.getByTestId('materials-handout-image').locator('img')).toBeVisible()
  const saved = await master.from('handouts').select('image_path').eq('title', title).single()
  const path = saved.data!.image_path!

  await asMaster.getByTestId('materials-owner-toggle').click()
  await expect(recipient(asMaster, 'none')).toHaveCount(0)
  await expect(asMaster.getByTestId('materials-recipients-save')).toBeDisabled()
  await recipient(asMaster, PLAYER_ID).click()
  await asMaster.getByTestId('materials-recipients-save').click()
  await expect(asMaster.getByTestId('materials-owner')).toHaveAttribute('data-lit', 'true')
  await expect(asMaster.getByTestId('materials-access')).toHaveAttribute('data-lit', 'false')

  await expect(card(asPlayer, title).getByTestId('materials-card-tag')).toBeVisible()
  await card(asPlayer, title).click()
  await expect(asPlayer.getByTestId('materials-handout-tag')).toBeVisible()
  await expect(asPlayer.getByTestId('materials-handout-image').locator('img')).toBeVisible()
  await expect(asPlayer.getByTestId('materials-handout-caption')).toHaveText('Подпись')
  await asPlayer.getByTestId('materials-handout-image').click()
  await expect(asPlayer.getByTestId('materials-viewer-note')).toHaveText('Подпись')

  await asMaster.getByTestId('materials-edit').click()
  await asMaster.getByTestId('materials-kind-text').click()
  await expect(asMaster.getByTestId('materials-swap-warning')).toBeVisible()
  await asMaster.getByTestId('materials-body-input').fill('Теперь текст')
  // The change of the kind deletes the picture, so it waits for the button
  await asMaster.getByTestId('materials-notes-input').fill('Заметка')
  await asMaster.waitForTimeout(900)
  await expect(asMaster.getByTestId('materials-save')).toHaveAttribute('data-save-state', 'dirty')
  expect((await master.storage.from('handout-images').download(path)).error).toBeNull()
  await asMaster.getByTestId('materials-save').click()
  await expect(asMaster.getByTestId('materials-save')).toHaveAttribute('data-save-state', 'saved')
  await asMaster.getByTestId('materials-cancel').click()
  await expect(asMaster.getByTestId('materials-handout-body')).toHaveText('Теперь текст')
  await expect(asPlayer.getByTestId('materials-viewer')).toHaveCount(0)
  await expect(asPlayer.getByTestId('materials-handout-body')).toHaveText('Теперь текст')
  expect((await master.storage.from('handout-images').download(path)).error).not.toBeNull()

  await asMaster.getByTestId('materials-owner-toggle').click()
  await recipient(asMaster, 'none').click()
  await asMaster.getByTestId('materials-recipients-save').click()
  await expect(asPlayer.getByTestId('materials-view')).toHaveCount(0)

  await asMaster.getByTestId('materials-handout-delete').click()
  await asMaster.getByTestId('materials-handout-delete').click()
  await expect(asMaster.getByTestId('materials-view')).toHaveCount(0)
  await expect(card(asMaster, title)).toHaveCount(0)
})

test('глаз в списке открывает выбор игроков под строкой', async ({ asMaster, asPlayer }) => {
  await openTab(asMaster, asPlayer)
  const master = await clientFor(asMaster)
  const title = `e2e-${Date.now()}-row`
  removeHandouts(master, title)
  await addText(asMaster, title, 'Текст')
  const row = asMaster.getByTestId('materials-list-item').filter({ hasText: title })
  await row.getByTestId('materials-list-access').click()
  await expect(row.getByTestId('materials-recipients')).toBeVisible()
  await asMaster.keyboard.press('Escape')
  await expect(row.getByTestId('materials-recipients')).toHaveCount(0)
  await expect(row.getByTestId('materials-list-access')).toBeFocused()
  await row.getByTestId('materials-list-access').click()
  await row.locator('[data-testid="materials-recipient"][data-profile-id="all"]').click()
  await row.getByTestId('materials-recipients-save').click()
  await expect(row).toHaveAttribute('data-open', 'true')
  await expect(row.getByTestId('materials-list-note')).toBeVisible()
  await expect(card(asPlayer, title)).toBeVisible()
})

test('неудачное сохранение оставляет находку в форме, повтор не создаёт вторую', async ({ asMaster }) => {
  await openTab(asMaster)
  const master = await clientFor(asMaster)
  const title = `e2e-${Date.now()}-retry`
  removeHandouts(master, title)
  const ids: string[] = []
  await asMaster.route('**/rest/v1/rpc/save_handout', async (route) => {
    ids.push(route.request().postDataJSON().p_id)
    // The first answer is lost after the server has saved it
    if (ids.length > 1) return route.continue()
    await route.fetch()
    await route.abort()
  })
  await asMaster.getByTestId('materials-add').click()
  await asMaster.getByTestId('materials-title-input').fill(title)
  await asMaster.getByTestId('materials-body-input').fill('Текст')
  await asMaster.getByTestId('materials-save').click()
  await expect(asMaster.getByTestId('materials-form-error')).toBeVisible()
  await expect(asMaster.getByTestId('materials-body-input')).toHaveValue('Текст')
  await asMaster.getByTestId('materials-tab-world').click()
  await asMaster.getByTestId('materials-leave-stay').click()
  await asMaster.getByTestId('materials-save').click()
  await expect(asMaster.getByTestId('materials-save')).toHaveAttribute('data-save-state', 'saved')
  expect(ids[0]).toBe(ids[1])
  expect((await master.from('handouts').select('id').eq('title', title)).data).toHaveLength(1)
})

test('находку можно открыть и сразу дать, пока доступ ещё сохраняется', async ({ asMaster }) => {
  await openTab(asMaster)
  const master = await clientFor(asMaster)
  const title = `e2e-${Date.now()}-queue`
  removeHandouts(master, title)
  await addText(asMaster, title, 'Текст')
  let release = () => {}
  const held = new Promise<void>((resolve) => (release = resolve))
  await asMaster.route('**/rest/v1/rpc/set_handout_access', async (route) => {
    await held
    await route.continue()
  })
  await asMaster.getByTestId('materials-access-toggle').click()
  await recipient(asMaster, 'all').click()
  await asMaster.getByTestId('materials-recipients-save').click()
  // The same choice waits for its save, the other one does not
  await expect(asMaster.getByTestId('materials-access-toggle')).toHaveAttribute('aria-disabled', 'true')
  await asMaster.getByTestId('materials-access-toggle').click({ force: true })
  await expect(asMaster.getByTestId('materials-recipients')).toHaveCount(0)
  await asMaster.getByTestId('materials-owner-toggle').click()
  await recipient(asMaster, PLAYER_ID).click()
  await asMaster.getByTestId('materials-recipients-save').click()
  release()
  await expect(asMaster.getByTestId('materials-access')).toHaveAttribute('data-lit', 'true')
  await expect(asMaster.getByTestId('materials-owner')).toHaveAttribute('data-lit', 'true')
  const { data } = await master.from('handouts').select('handout_owners(profile_id)').eq('title', title).single()
  expect(data?.handout_owners?.profile_id).toBe(PLAYER_ID)
})

test('форма находки, удалённой на другом устройстве, не возвращает её', async ({ asMaster }) => {
  await openTab(asMaster)
  const master = await clientFor(asMaster)
  const title = `e2e-${Date.now()}-gone`
  removeHandouts(master, title)
  await addText(asMaster, title, 'Текст')
  await asMaster.getByTestId('materials-edit').click()
  const { data } = await master.from('handouts').select('id').eq('title', title).single()
  expect((await master.rpc('delete_handout', { p_id: data!.id })).error).toBeNull()
  await asMaster.getByTestId('materials-body-input').fill('Новый текст')
  await expect(asMaster.getByTestId('materials-form-error')).toBeVisible()
  await expect(asMaster.getByTestId('materials-body-input')).toHaveValue('Новый текст')
  expect((await master.from('handouts').select('id').eq('title', title)).data).toHaveLength(0)
})

test('у игрока, которого убрали из игры, вещь можно забрать', async ({ asMaster }) => {
  await openTab(asMaster)
  const master = await clientFor(asMaster)
  const title = `e2e-${Date.now()}-left`
  const leaver = OTHER_PLAYER_ID
  removeHandouts(master, title)
  await addText(asMaster, title, 'Текст')
  await asMaster.getByTestId('materials-owner-toggle').click()
  await recipient(asMaster, leaver).click()
  await asMaster.getByTestId('materials-recipients-save').click()
  await expect(asMaster.getByTestId('materials-recipients')).toHaveCount(0)
  const owners = async () => {
    const { data } = await master.from('handouts').select('handout_owners(profile_id)').eq('title', title).single()
    return [data?.handout_owners ?? []].flat().map(({ profile_id }) => profile_id)
  }
  await expect.poll(owners).toEqual([leaver])

  // The base stays as it is, the page reads that the player is out of the game
  await asMaster.route(/\/rest\/v1\/profiles\?/, async (route) => {
    const response = await route.fetch()
    const list: unknown = await response.json()
    const json = Array.isArray(list)
      ? list.map((profile) => (profile.id === leaver ? { ...profile, archived_at: '2026-01-01' } : profile))
      : list
    await route.fulfill({ response, json })
  })
  await asMaster.reload()
  await openTab(asMaster)
  await card(asMaster, title).click()
  await asMaster.getByTestId('materials-owner-toggle').click()
  await expect(recipient(asMaster, leaver)).toHaveCount(0)
  await expect(recipient(asMaster, 'none')).toHaveAttribute('data-selected', 'false')
  await recipient(asMaster, 'none').click()
  await asMaster.getByTestId('materials-recipients-save').click()
  await expect.poll(owners).toEqual([])
})
