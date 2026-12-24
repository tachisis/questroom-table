import type { Page } from '@playwright/test'
import { clientFor, test, expect } from './fixtures.ts'
import { OTHER_PLAYER_ID, PLAYER_ID } from './test-profiles.ts'

// «Находки» in the smartphone view (docs/finds.md, section 9). The list is shared with the other tests of the
// `write` project, so every test makes its own rows and removes them.

test.describe.configure({ timeout: 90_000 })

let cleanup: (() => Promise<unknown>)[] = []

test.afterEach(async () => {
  const steps = cleanup.reverse()
  cleanup = []
  for (const step of steps) await step()
})

async function run(query: PromiseLike<{ error: unknown }>) {
  const { error } = await query
  if (error) throw error
}

async function addHandout(master: Awaited<ReturnType<typeof clientFor>>, name: string) {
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
  cleanup.push(async () => run(master.rpc('delete_handout', { p_id: id })))
  return id
}

const rowOf = (page: Page, id: string) => page.locator(`[data-testid="compact-handouts-row"][data-handout-id="${id}"]`)
const opened = (page: Page) => page.getByTestId('compact-handout')
const depth = (page: Page) => page.evaluate(() => window.history.state?.compactDepth ?? 0)

test('находки на смартфоне: счётчик, два блока, «Назад», показ и передача', async ({ asMaster, asPlayer }) => {
  await asPlayer.setViewportSize({ width: 320, height: 568 })
  await Promise.all([asMaster.goto('./#/materials'), asPlayer.goto('./#/table')])
  const master = await clientFor(asMaster)
  const tab = asPlayer.getByTestId('compact-tab-handouts')
  await tab.click()
  await expect(asPlayer.getByTestId('materials-empty')).toBeVisible()
  await asPlayer.getByTestId('compact-tab-messages').click()

  const note = await addHandout(master, 'note')
  const key = await addHandout(master, 'key')
  await run(master.rpc('set_handout_access', { p_handout_id: note, p_profile_ids: [PLAYER_ID] }))
  await run(master.rpc('set_handout_owner', { p_handout_id: key, p_profile_id: PLAYER_ID }))
  await expect(asPlayer.getByTestId('compact-tab-handouts-count')).toHaveText('2')
  // The counter replaces the card in the corner
  await expect(asPlayer.getByTestId('handout-notification')).toHaveCount(0)

  await tab.click()
  await expect(asPlayer.locator('[data-block="things"]').locator(rowOf(asPlayer, key))).toBeVisible()
  await expect(asPlayer.locator('[data-block="shown"]').locator(rowOf(asPlayer, note))).toBeVisible()
  expect(await asPlayer.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)

  await rowOf(asPlayer, note).click()
  await expect(opened(asPlayer).getByTestId('materials-handout-body')).toHaveText('Текст note')
  await expect(opened(asPlayer).getByTestId('handout-owner-actions')).toHaveCount(0)
  await expect(tab).toHaveCount(0)
  await asPlayer.goBack()
  await expect(rowOf(asPlayer, note)).toBeVisible()
  await expect(rowOf(asPlayer, note).getByTestId('compact-handouts-new')).toHaveCount(0)
  await expect(asPlayer.getByTestId('compact-tab-handouts-count')).toHaveText('1')

  // The arrow does the same and leaves no extra step in the history
  await rowOf(asPlayer, key).click()
  await expect.poll(() => depth(asPlayer)).toBe(1)
  await asPlayer.getByTestId('phone-back').click()
  await expect(rowOf(asPlayer, key)).toBeVisible()
  await expect.poll(() => depth(asPlayer)).toBe(0)

  await rowOf(asPlayer, key).click()
  const other = asPlayer.locator(`[data-testid="materials-recipient"][data-profile-id="${OTHER_PLAYER_ID}"]`)
  const save = asPlayer.getByTestId('materials-recipients-save')
  await asPlayer.getByTestId('handout-show').click()
  await other.click()
  await save.click()
  await expect(asPlayer.getByTestId('handout-viewers')).toBeVisible()
  await asPlayer.getByTestId('handout-stop-show').click()
  await expect(asPlayer.getByTestId('handout-viewers')).toHaveCount(0)

  // Passed on by the second press: the list is back without it
  await asPlayer.getByTestId('handout-pass').click()
  await other.click()
  await save.click()
  await save.click()
  await expect(asPlayer.getByTestId('compact-handouts')).toBeVisible()
  await expect(rowOf(asPlayer, key)).toHaveCount(0)
  await expect.poll(() => depth(asPlayer)).toBe(0)

  // Closed by the master while it is open here
  await rowOf(asPlayer, note).click()
  await expect(opened(asPlayer)).toBeVisible()
  await run(master.rpc('set_handout_access', { p_handout_id: note, p_profile_ids: [] }))
  await expect(opened(asPlayer)).toHaveCount(0)
  await expect(asPlayer.getByTestId('materials-empty')).toBeVisible()
})

test('увеличенная картинка: «Назад» закрывает сначала её, потом находку', async ({ asMaster, asPlayer }) => {
  await asPlayer.setViewportSize({ width: 390, height: 844 })
  await Promise.all([asMaster.goto('./#/materials'), asPlayer.goto('./#/table')])
  const master = await clientFor(asMaster)
  const id = crypto.randomUUID()
  const path = `handouts/${id}/${crypto.randomUUID()}.webp`
  const image = await asMaster.evaluate(async () => {
    const canvas = document.createElement('canvas')
    canvas.width = 60
    canvas.height = 40
    canvas.getContext('2d')!.fillRect(0, 0, 60, 40)
    return canvas.toDataURL('image/webp').split(',')[1]
  })
  const uploaded = await master.storage
    .from('handout-images')
    .upload(path, Buffer.from(image, 'base64'), { contentType: 'image/webp' })
  expect(uploaded.error).toBeNull()
  cleanup.push(() => master.storage.from('handout-images').remove([path]))
  await run(
    master.rpc('save_handout', {
      p_id: id,
      p_title: `e2e-${Date.now()}-picture`,
      p_body: null,
      p_image_path: path,
      p_image_caption: 'Подпись',
      p_notes: '',
      p_is_new: true,
    }),
  )
  cleanup.push(async () => run(master.rpc('delete_handout', { p_id: id })))
  await run(master.rpc('set_handout_access', { p_handout_id: id, p_profile_ids: [PLAYER_ID] }))

  await asPlayer.getByTestId('compact-tab-handouts').click()
  await rowOf(asPlayer, id).click()
  await asPlayer.getByTestId('materials-handout-image').click()
  await expect(asPlayer.getByTestId('materials-viewer-image')).toBeVisible()
  await expect.poll(() => depth(asPlayer)).toBe(2)
  await asPlayer.goBack()
  await expect(asPlayer.getByTestId('materials-viewer')).toHaveCount(0)
  await expect(opened(asPlayer)).toBeVisible()
  await asPlayer.goBack()
  await expect(rowOf(asPlayer, id)).toBeVisible()

  // The cross and then the arrow: both steps leave the history
  await rowOf(asPlayer, id).click()
  await asPlayer.getByTestId('materials-handout-image').click()
  await asPlayer.getByTestId('materials-viewer-close').click()
  await expect.poll(() => depth(asPlayer)).toBe(1)
  await asPlayer.getByTestId('phone-back').click()
  await expect.poll(() => depth(asPlayer)).toBe(0)
  await expect(asPlayer.getByTestId('compact-player')).toHaveAttribute('data-tab', 'handouts')
})
