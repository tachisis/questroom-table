import { expect, test } from './fixtures.ts'
import type { Page } from '@playwright/test'
import type { Dossier } from '../src/lib/repositories/characters.ts'
import { OTHER_PLAYER_ID, PLAYER_ID, THIRD_PLAYER_ID } from './test-profiles.ts'

const player: Omit<Dossier, 'kind'> = {
  id: 'player',
  profile_id: PLAYER_ID,
  npc_id: null,
  name: 'Имя персонажа',
  alias: '',
  role_description: '',
  age: '',
  occupation: '',
  status: 'alive',
  portrait_path: null,
  in_scene: false,
  revealed: true,
  relations: [],
  biography: '',
}
const npc = {
  ...player,
  id: 'npc',
  npc_id: 'npc',
  profile_id: null,
  name: '',
  alias: 'Ася',
  status: 'dead',
  in_scene: true,
}
async function openCatalog(page: Page) {
  await page.route('**/rest/v1/rpc/list_character_dossiers*', (route) => route.fulfill({ json: [npc, player] }))
  await page.route('**/rest/v1/rpc/read_character_secrets*', (route) => route.fulfill({ json: [] }))
  await page.goto('./#/characters')
  await expect(page.getByTestId('character-card')).toHaveCount(2)
}
test('Player catalog sorts players first and narrows the grid while typing', async ({ asPlayer: page }) => {
  await openCatalog(page)
  await expect(page.getByTestId('character-card').first()).toHaveAttribute('data-character-id', 'player')
  await expect(page.getByTestId('character-add')).toHaveCount(0)
  await page.getByTestId('character-search').fill('ас')
  await expect(page.getByTestId('character-card')).toHaveCount(1)
  await expect(page.getByTestId('character-card').first()).toHaveAttribute('data-selected', 'true')
  await page.getByTestId('search-field-clear').click()
  await expect(page.getByTestId('character-card')).toHaveCount(2)
  await expect(page.getByTestId('character-dossier')).toHaveCount(0)
  await page.getByTestId('character-search').fill('АСЯ')
  await expect(page.getByTestId('character-card').first()).toHaveAttribute('data-selected', 'true')
  await expect(page.getByTestId('character-edit')).toHaveCount(0)
  await page.locator('[data-filter="npc"]').click()
  await page.locator('[data-filter="alive"]').click()
  await expect(page.getByTestId('character-dossier')).toHaveCount(0)
  await expect(page.getByTestId('character-empty')).toBeVisible()
  await page.getByTestId('character-reset').click()
  await expect(page.getByTestId('character-card')).toHaveCount(2)
})
test('Master cannot delete a player or a scene NPC and must supply a name or alias', async ({ asMaster: page }) => {
  await openCatalog(page)
  for (const id of ['player', 'npc']) {
    await page.locator('[data-character-id="' + id + '"]').click()
    await page.getByTestId('character-edit').click()
    if (id === 'player') await expect(page.getByTestId('character-delete')).toHaveCount(0)
    else await expect(page.getByTestId('character-delete')).toBeDisabled()
    await page.getByTestId('character-close').click()
  }
  await page.getByTestId('character-add').click()
  await expect(page.getByTestId('character-save')).toBeDisabled()
  await page.getByTestId('character-name').fill('   ')
  await expect(page.getByTestId('character-save')).toBeDisabled()
  await expect(page.getByTestId('character-form-missing')).toBeVisible()
  await page.getByTestId('character-add-secret').click()
  await expect(page.getByTestId('character-visibility')).toHaveValue('master')
})
test('Status filters add up, and a filter change keeps the dossier open while the card stays', async ({
  asPlayer: page,
}) => {
  await openCatalog(page)
  await page.locator('[data-filter="alive"]').click()
  await page.locator('[data-filter="dead"]').click()
  await expect(page.getByTestId('character-card')).toHaveCount(2)
  await page.locator('[data-character-id="npc"]').click()
  await page.locator('[data-filter="alive"]').click()
  await expect(page.getByTestId('character-dossier')).toBeVisible()
  await page.locator('[data-filter="npc"]').click()
  await expect(page.getByTestId('character-dossier')).toBeVisible()
  await expect(page.getByTestId('character-card')).toHaveCount(1)
})
test('Several matches stay alone, open nothing and highlight only the clicked card', async ({ asPlayer: page }) => {
  const twin = { ...npc, id: 'twin', npc_id: 'twin', status: 'alive' as const }
  await page.route('**/rest/v1/rpc/list_character_dossiers*', (route) => route.fulfill({ json: [npc, player, twin] }))
  await page.route('**/rest/v1/rpc/read_character_secrets*', (route) => route.fulfill({ json: [] }))
  await page.goto('./#/characters')
  await page.getByTestId('character-search').fill('ася')
  await expect(page.getByTestId('character-card')).toHaveCount(2)
  await expect(page.locator('[data-character-id="player"]')).toHaveCount(0)
  await expect(page.getByTestId('character-dossier')).toHaveCount(0)
  await expect(page.locator('[data-selected="true"]')).toHaveCount(0)
  await page.locator('[data-character-id="twin"]').click()
  await expect(page.locator('[data-selected="true"]')).toHaveCount(1)
  await page.locator('[data-filter="alive"]').click()
  await expect(page.getByTestId('character-dossier')).toBeVisible()
})
test('Master deletes an NPC by a second press and confirms dropping unsaved edits', async ({ asMaster: page }) => {
  const free = { ...npc, id: 'free', npc_id: 'free', alias: 'Свободный', in_scene: false }
  let deletes = 0
  await page.route('**/rest/v1/rpc/list_character_dossiers*', (route) =>
    route.fulfill({ json: deletes ? [player] : [player, free] }),
  )
  await page.route('**/rest/v1/rpc/read_character_secrets*', (route) => route.fulfill({ json: [] }))
  await page.route('**/rest/v1/rpc/save_character_dossier*', (route) =>
    route.fulfill({ status: 400, json: { message: 'Refused' } }),
  )
  await page.route('**/rest/v1/npcs*', (route) => {
    if (route.request().method() !== 'DELETE') return route.fallback()
    deletes += 1
    return route.fulfill({ status: 204, body: '' })
  })
  await page.goto('./#/characters')
  await page.locator('[data-character-id="free"]').click()
  await page.getByTestId('character-edit').click()
  await page.getByTestId('character-alias').fill('Боря')
  await page.getByTestId('character-cancel').click()
  await expect(page.getByTestId('materials-leave-dialog')).toBeVisible()
  await page.getByTestId('materials-leave-stay').click()
  await expect(page.getByTestId('character-alias')).toHaveValue('Боря')
  await page.getByTestId('character-cancel').click()
  await page.getByTestId('materials-leave-discard').click()
  await expect(page.getByTestId('character-alias')).toHaveCount(0)

  await page.getByTestId('character-edit').click()
  await page.getByTestId('character-delete').click()
  await expect(page.getByTestId('character-delete')).toHaveAttribute('data-confirm', 'true')
  expect(deletes).toBe(0)
  await page.getByTestId('character-delete').click()
  await expect(page.getByTestId('character-card')).toHaveCount(1)
  expect(deletes).toBe(1)
})

test('Master saves secret readers and relations picked with checkboxes', async ({ asMaster: page }) => {
  const secrets = [
    { body: 'Видела всё из окна.', visibility: 'selected', readers: [OTHER_PLAYER_ID] },
    { body: 'Боится высоты.', visibility: 'all', readers: [] },
  ]
  let saved: Record<string, unknown> | null = null
  await page.route('**/rest/v1/rpc/list_character_dossiers*', (route) => route.fulfill({ json: [npc, player] }))
  await page.route('**/rest/v1/rpc/read_character_secrets*', (route) => route.fulfill({ json: secrets }))
  await page.route('**/rest/v1/rpc/save_character_dossier*', (route) => {
    saved = route.request().postDataJSON().payload
    return route.fulfill({ json: npc.id })
  })
  await page.goto('./#/characters')
  await page.locator('[data-character-id="npc"]').click()
  // The master sees who each secret is open to
  await expect(page.getByTestId('character-secret-entry')).toHaveCount(2)
  await expect(page.getByTestId('character-secret-entry').first()).toHaveAttribute('data-visibility', 'selected')
  await expect(page.getByTestId('character-dead-mark')).toHaveCount(1)

  await page.getByTestId('character-edit').click()
  await page.locator(`[data-profile-id="${PLAYER_ID}"]`).click()
  await page.locator(`[data-profile-id="${OTHER_PLAYER_ID}"]`).click()
  await page.locator(`[data-profile-id="${THIRD_PLAYER_ID}"]`).click()
  await page.getByTestId('character-relations').click()
  await page.locator('[data-relation-id="player"]').click()
  await expect(page.getByTestId('character-save')).toHaveAttribute('data-save-state', 'saved')
  await page.getByTestId('character-cancel').click()
  await expect(page.getByTestId('character-name')).toHaveCount(0)
  expect(saved).toMatchObject({
    id: 'npc',
    relations: ['player'],
    secrets: [
      { body: 'Видела всё из окна.', visibility: 'selected', readers: [PLAYER_ID, THIRD_PLAYER_ID].sort() },
      { body: 'Боится высоты.', visibility: 'all', readers: [] },
    ],
  })
})
test('A reader removed from the game cannot be chosen but keeps the access after a save', async ({
  asMaster: page,
}) => {
  let saved: { secrets?: unknown } = {}
  await page.route('**/rest/v1/profiles?*', async (route) => {
    const response = await route.fetch()
    const list = (await response.json()) as { id: string }[]
    await route.fulfill({
      json: list.map((profile) =>
        profile.id === OTHER_PLAYER_ID ? { ...profile, archived_at: '2026-01-01' } : profile,
      ),
    })
  })
  await page.route('**/rest/v1/rpc/list_character_dossiers*', (route) => route.fulfill({ json: [npc, player] }))
  await page.route('**/rest/v1/rpc/read_character_secrets*', (route) =>
    route.fulfill({ json: [{ body: 'Видела всё из окна.', visibility: 'selected', readers: [OTHER_PLAYER_ID] }] }),
  )
  await page.route('**/rest/v1/rpc/save_character_dossier*', (route) => {
    saved = route.request().postDataJSON().payload
    return route.fulfill({ json: npc.id })
  })
  await page.goto('./#/characters')
  await page.locator('[data-character-id="npc"]').click()
  await page.getByTestId('character-edit').click()
  await expect(page.getByTestId('character-archived-readers')).toBeVisible()
  await expect(page.locator(`[data-profile-id="${OTHER_PLAYER_ID}"]`)).toHaveCount(0)
  await page.locator(`[data-profile-id="${PLAYER_ID}"]`).click()
  await expect(page.getByTestId('character-save')).toHaveAttribute('data-save-state', 'saved')
  expect(saved.secrets).toEqual([
    { body: 'Видела всё из окна.', visibility: 'selected', readers: [PLAYER_ID, OTHER_PLAYER_ID].sort() },
  ])
})

test('A player sees open secrets without their audience', async ({ asPlayer: page }) => {
  await page.route('**/rest/v1/rpc/list_character_dossiers*', (route) => route.fulfill({ json: [npc, player] }))
  await page.route('**/rest/v1/rpc/read_character_secrets*', (route) =>
    route.fulfill({ json: [{ body: 'Боится высоты.' }] }),
  )
  await page.goto('./#/characters')
  await page.locator('[data-character-id="npc"]').click()
  await expect(page.getByTestId('character-secret-entry')).toHaveCount(1)
  await expect(page.getByTestId('character-secret-entry')).not.toHaveAttribute('data-visibility', /.+/)
})
test('Search ignores «ё», Esc clears it, and a refused filter change keeps the box as it was', async ({
  asMaster: page,
}) => {
  const fedor = { ...npc, id: 'fedor', npc_id: 'fedor', name: 'Фёдор Ёлкин', alias: '', status: 'alive' as const }
  await page.route('**/rest/v1/rpc/list_character_dossiers*', (route) => route.fulfill({ json: [npc, player, fedor] }))
  await page.route('**/rest/v1/rpc/read_character_secrets*', (route) => route.fulfill({ json: [] }))
  await page.goto('./#/characters')
  await page.getByTestId('character-search').fill('федор елк')
  await expect(page.getByTestId('character-card')).toHaveCount(1)
  await expect(page.getByTestId('character-dossier')).toBeVisible()
  await page.getByTestId('character-search').press('Escape')
  await expect(page.getByTestId('character-card')).toHaveCount(3)
  await expect(page.getByTestId('character-dossier')).toHaveCount(0)

  await page.locator('[data-character-id="fedor"]').click()
  await page.getByTestId('character-edit').click()
  await page.route('**/rest/v1/rpc/save_character_dossier*', (route) =>
    route.fulfill({ status: 400, json: { message: 'Refused' } }),
  )
  await page.getByTestId('character-alias').fill('Федя')
  await page.locator('[data-filter="dead"]').click()
  await expect(page.getByTestId('materials-leave-dialog')).toBeVisible()
  await page.getByTestId('materials-leave-stay').click()
  await expect(page.locator('[data-filter="dead"] input')).not.toBeChecked()
  await expect(page.getByTestId('character-card')).toHaveCount(3)
  await page.locator('[data-filter="dead"]').click()
  await page.getByTestId('materials-leave-discard').click()
  await expect(page.locator('[data-filter="dead"] input')).toBeChecked()
  await expect(page.getByTestId('character-card')).toHaveCount(1)
})

test('A hidden NPC is marked with an icon instead of a word, and the card photo is not tall', async ({
  asMaster: page,
}) => {
  await page.route('**/rest/v1/rpc/list_character_dossiers*', (route) =>
    route.fulfill({ json: [{ ...npc, revealed: false }, player] }),
  )
  await page.route('**/rest/v1/rpc/read_character_secrets*', (route) => route.fulfill({ json: [] }))
  await page.goto('./#/characters')
  const hidden = page.locator('[data-testid="character-card"][data-character-id="npc"]')
  await expect(hidden.getByTestId('character-concealed-mark')).toHaveAttribute('aria-label', 'Скрыт от игроков')
  await expect(hidden.getByTestId('character-dead-mark')).toBeVisible()
  await expect(page.getByTestId('character-concealed-mark')).toHaveCount(1)
  const photo = (await hidden.locator('[data-shape="card"]').boundingBox())!
  expect(Math.abs(photo.width - photo.height)).toBeLessThan(1)
})

test('The photo of a dossier is chosen, replaced and removed with an icon', async ({ asMaster: page }) => {
  await openCatalog(page)
  await page.locator('[data-character-id="npc"]').click()
  await page.getByTestId('character-edit').click()
  const upload = page.getByTestId('character-portrait-upload')
  const remove = page.getByTestId('character-portrait-upload-remove')
  await expect(remove).toHaveCount(0)
  await expect(page.getByTestId('character-portrait-upload-message')).toBeEmpty()

  const chooser = page.waitForEvent('filechooser')
  await page.getByTestId('character-portrait-upload-select').click()
  const buffer = await page.screenshot()
  await (await chooser).setFiles({ name: 'photo.png', mimeType: 'image/png', buffer })
  await expect(upload.locator('img')).toBeVisible()
  // Both buttons stay in one line under the photo
  const select = (await page.getByTestId('character-portrait-upload-select').boundingBox())!
  expect((await remove.boundingBox())!.y).toBe(select.y)

  await remove.click()
  await expect(upload.locator('img')).toHaveCount(0)
  await expect(remove).toHaveCount(0)
})

// The dossier of a hidden NPC and its secrets, as the server would keep them
async function mockDossier(page: Page, start: Partial<typeof npc> & { revealed: boolean }) {
  type Secret = { body: string; visibility: string; readers: string[] }
  const state = {
    dossiers: [{ ...npc, ...start }, player] as Record<string, unknown>[],
    secrets: [] as Secret[],
    payloads: [] as Record<string, unknown>[],
    failNext: false,
    // The save happens, its answer is lost
    loseNext: false,
  }
  await page.route('**/rest/v1/rpc/list_character_dossiers*', (route) => route.fulfill({ json: state.dossiers }))
  await page.route('**/rest/v1/rpc/read_character_secrets*', (route) => route.fulfill({ json: state.secrets }))
  await page.route('**/rest/v1/rpc/save_character_dossier*', (route) => {
    const { payload } = route.request().postDataJSON()
    state.payloads.push(payload)
    if (state.failNext) return route.abort()
    // The server refuses secrets that are not the ones it has
    if (JSON.stringify(payload.original_secrets) !== JSON.stringify(state.secrets))
      return route.fulfill({ status: 400, json: { message: 'SECRETS_CHANGED' } })
    const id = payload.id ?? 'created'
    if (!payload.id && state.dossiers.some((dossier) => dossier.npc_id === payload.npc_id))
      return route.fulfill({ status: 409, json: { message: 'duplicate key value' } })
    const { secrets, original_secrets: _, ...fields } = payload
    if (!payload.id) state.dossiers.push({ ...npc, in_scene: false, revealed: false, id })
    state.dossiers = state.dossiers.map((dossier) => (dossier.id === id ? { ...dossier, ...fields, id } : dossier))
    // Its own order of the readers
    state.secrets = (secrets as Secret[]).map((secret) => ({ ...secret, readers: secret.readers.toReversed() }))
    if (state.loseNext) {
      state.loseNext = false
      return route.abort()
    }
    return route.fulfill({ json: id })
  })
  await page.goto('./#/characters')
  return state
}
const saveState = (page: Page, state: string) =>
  expect(page.getByTestId('character-save')).toHaveAttribute('data-save-state', state)

test('A dossier saves itself: an unfinished secret waits, the next saves know the stored ones', async ({
  asMaster: page,
}) => {
  const state = await mockDossier(page, { revealed: false })
  await page.locator('[data-character-id="npc"]').click()
  await page.getByTestId('character-edit').click()
  await saveState(page, 'saved')
  await page.getByTestId('character-biography').fill('Биография')
  await expect.poll(() => state.payloads.length).toBe(1)
  await page.getByTestId('character-add-secret').click()
  await saveState(page, 'saved')
  await page.getByTestId('character-secret-body').fill('Тайна')
  await expect.poll(() => state.secrets.length).toBe(1)

  // Without readers it is not finished; the rest is saved, and the server keeps the last whole version
  await page.getByTestId('character-visibility').selectOption('selected')
  await page.getByTestId('character-biography').fill('Биография 2')
  await expect.poll(() => state.dossiers[0].biography).toBe('Биография 2')
  expect(state.secrets).toEqual([{ body: 'Тайна', visibility: 'master', readers: [] }])
  await expect(page.getByTestId('character-form-missing')).toBeVisible()
  await saveState(page, 'dirty')
  await expect(page.getByTestId('character-save')).toBeDisabled()

  await page.locator(`[data-profile-id="${PLAYER_ID}"]`).click()
  await page.locator(`[data-profile-id="${OTHER_PLAYER_ID}"]`).click()
  await expect.poll(() => state.secrets[0].readers.length).toBe(2)
  await page.getByTestId('character-biography').fill('Биография 3')
  await expect.poll(() => state.dossiers[0].biography).toBe('Биография 3')
  await saveState(page, 'saved')

  await page.getByTestId('character-secret-delete').click()
  await page.getByTestId('character-secret-delete').click()
  await expect.poll(() => state.secrets).toEqual([])
  await page.getByTestId('character-cancel').click()
  await expect(page.getByTestId('character-form')).toHaveCount(0)
})

test('An open dossier gives players a text only when the field is left', async ({ asMaster: page }) => {
  const state = await mockDossier(page, { revealed: true })
  await page.locator('[data-character-id="npc"]').click()
  await page.getByTestId('character-edit').click()
  await page.getByTestId('character-biography').fill('Недопис')
  await page.waitForTimeout(900)
  expect(state.payloads).toEqual([])
  // A choice in a list does not take the text that is still being typed
  await page.getByTestId('character-status').selectOption('unknown')
  await expect.poll(() => state.dossiers[0].status).toBe('unknown')
  expect(state.dossiers[0].biography).toBe('')
  await page.getByTestId('character-age').focus()
  await expect.poll(() => state.dossiers[0].biography).toBe('Недопис')
})

test('A new NPC is made only by the button, with one id also after a lost answer', async ({ asMaster: page }) => {
  const state = await mockDossier(page, { revealed: false })
  await page.getByTestId('character-add').click()
  await page.getByTestId('character-name').fill('Имя NPC')
  await page.getByTestId('character-age').fill('30')
  await page.getByTestId('character-biography').focus()
  await page.waitForTimeout(900)
  expect(state.payloads).toEqual([])
  state.failNext = true
  await page.getByTestId('character-save').click()
  await saveState(page, 'error')
  await page.getByTestId('character-biography').fill('Биография')
  await page.getByTestId('character-age').focus()
  await page.waitForTimeout(900)
  expect(state.payloads).toHaveLength(1)
  state.failNext = false
  await page.getByTestId('character-save').click()
  await saveState(page, 'saved')
  await expect(page.getByTestId('character-form')).toHaveAttribute('data-character-id', 'created')
  expect(state.payloads[1].npc_id).toBe(state.payloads[0].npc_id)
  // The same record from now on
  await page.getByTestId('character-biography').fill('Биография 2')
  await expect.poll(() => state.payloads.at(-1)?.id).toBe('created')
  await expect(page.getByTestId('character-card')).toHaveCount(3)
})

test('A new NPC whose creation lost its answer is found, not made again', async ({ asMaster: page }) => {
  const state = await mockDossier(page, { revealed: false })
  await page.getByTestId('character-add').click()
  await page.getByTestId('character-name').fill('Имя NPC')
  await page.getByTestId('character-age').fill('30')
  state.loseNext = true
  await page.getByTestId('character-save').click()
  await saveState(page, 'error')
  await page.getByTestId('character-biography').fill('Биография')
  await page.getByTestId('character-save').click()
  await saveState(page, 'saved')
  await expect(page.getByTestId('character-form')).toHaveAttribute('data-character-id', 'created')
  expect(state.payloads.at(-1)).toMatchObject({ id: 'created', biography: 'Биография' })
  await expect(page.getByTestId('character-card')).toHaveCount(3)
})

test('A secret whose save lost its answer does not block the next saves', async ({ asMaster: page }) => {
  const state = await mockDossier(page, { revealed: false })
  await page.locator('[data-character-id="npc"]').click()
  await page.getByTestId('character-edit').click()
  await page.getByTestId('character-add-secret').click()
  state.loseNext = true
  await page.getByTestId('character-secret-body').fill('Тайна')
  await saveState(page, 'error')
  await page.getByTestId('character-biography').fill('Биография')
  await expect.poll(() => state.dossiers[0].biography).toBe('Биография')
  await saveState(page, 'saved')
})

test('The name of a hidden NPC waits until its field is left', async ({ asMaster: page }) => {
  const state = await mockDossier(page, { revealed: false })
  await page.locator('[data-character-id="npc"]').click()
  await page.getByTestId('character-edit').click()
  await page.getByTestId('character-name').fill('Новое имя')
  await page.waitForTimeout(900)
  expect(state.payloads).toEqual([])
  await page.getByTestId('character-biography').focus()
  await expect.poll(() => state.dossiers[0].name).toBe('Новое имя')
})
