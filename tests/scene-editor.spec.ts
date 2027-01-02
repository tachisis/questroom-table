import { SITE_PATH } from '../src/game/game.ts'
import { test, expect } from './fixtures.ts'
import type { Page, Route } from '@playwright/test'

interface MockState {
  locations: { id: string; title: string; created_at: string }[]
  maps: {
    id: string
    location_id: string
    label: string
    storage_path: string
    sort_order: number
    is_open_to_players: boolean
    created_at: string
  }[]
  npcs: {
    id: string
    name: string
    alias: string
    occupation: string
    portrait_path: string | null
    sleep: number
    hunger: number
    physical: number
    mental: number
    created_at: string
    updated_at: string
  }[]
  npcNotes: { npc_id: string; content: string }[]
  scenes: {
    id: string
    location_id: string
    selected_map_id: string | null
    title: string
    status: string
    scene_line_text: string
    created_at: string
    updated_at: string
    completed_at: string | null
  }[]
  sceneNotes: { scene_id: string; content: string }[]
  photos: {
    id: string
    scene_id: string
    storage_path: string
    caption: string
    hidden: boolean
    sort_order: number
    created_at: string
  }[]
  sceneNpcs: { scene_id: string; npc_id: string }[]
  ambushes: { scene_id: string; npc_id: string }[]
  snapshots: { scene_id: string; snapshot: unknown; created_at: string }[]
  npcPatches: Partial<MockState['npcs'][number]>[]
  photoPatches: number
  photoPatchDelayMs: number
  sceneInserts: number
  failSceneNotes: boolean
  failNextReload: boolean
  failDeleteActive: boolean
}

function createMockState(): MockState {
  const now = '2026-12-17T12:00:00.000Z'
  return {
    locations: [
      { id: 'loc-1', title: 'Локация 1', created_at: now },
      { id: 'loc-2', title: 'Заброшенный причал', created_at: now },
    ],
    maps: [
      {
        id: 'map-2',
        location_id: 'loc-2',
        label: 'Пирс',
        storage_path: 'locations/loc-2/map-2.webp',
        sort_order: 0,
        is_open_to_players: false,
        created_at: now,
      },
    ],
    npcs: [
      {
        id: 'npc-1',
        name: 'Сторож',
        alias: '',
        occupation: 'Смотритель',
        portrait_path: null,
        sleep: 8,
        hunger: 7,
        physical: 6,
        mental: 9,
        created_at: now,
        updated_at: now,
      },
    ],
    npcNotes: [{ npc_id: 'npc-1', content: 'Секрет сторожа' }],
    scenes: [
      {
        id: 'scene-1',
        location_id: 'loc-1',
        selected_map_id: null,
        title: 'Сцена 1',
        status: 'ready',
        scene_line_text: 'Ворота скрипят',
        created_at: now,
        updated_at: now,
        completed_at: null,
      },
      {
        id: 'scene-2',
        location_id: 'loc-2',
        selected_map_id: null,
        title: 'Прошлая встреча',
        status: 'completed',
        scene_line_text: 'Туман над водой',
        created_at: now,
        updated_at: now,
        completed_at: now,
      },
    ],
    sceneNotes: [{ scene_id: 'scene-1', content: 'Заметка к первой сцене' }],
    photos: [],
    sceneNpcs: [],
    ambushes: [],
    snapshots: [],
    npcPatches: [],
    photoPatches: 0,
    photoPatchDelayMs: 0,
    sceneInserts: 0,
    failSceneNotes: false,
    failNextReload: false,
    failDeleteActive: false,
  }
}

const locationOption = (page: Page, id: string) =>
  page.locator(`[data-testid="scene-editor-location-option"][data-location-id="${id}"]`)
const chooseLocation = (page: Page, id: string) => locationOption(page, id).click()

async function setupSceneEditorMocks(page: Page, state: MockState) {
  const restPrefix = `${process.env.VITE_SUPABASE_URL!}/rest/v1/`

  await page.route(`${restPrefix}**`, async (route: Route) => {
    const request = route.request()
    const url = new URL(request.url())
    const path = url.pathname.replace(/^.*\/rest\/v1\//, '')
    const method = request.method()

    const json = (body: unknown, status = 200) =>
      route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })

    // Let profiles pass through for auth.verifySession()
    if (path === 'profiles') {
      await route.continue()
      return
    }

    // Not the real row: a scene that happens to be on the shared table would make the editor load its data twice
    if (path === 'table_state') {
      await json({
        id: 1,
        active_scene_id: null,
        active_map_id: null,
        scene_line_text: '',
        updated_at: '2026-12-17T12:00:00.000Z',
      })
      return
    }

    if (method === 'GET' && state.failNextReload && path === 'locations') {
      state.failNextReload = false
      await json({ code: '500', message: 'Internal error' }, 500)
      return
    }

    if (method === 'GET') {
      if (path === 'locations') return json(state.locations)
      if (path === 'location_maps') return json(state.maps)
      if (path === 'location_photos') return json([])
      if (path === 'npcs') {
        const id = url.searchParams.get('id')?.replace('eq.', '')
        return json(id ? state.npcs.find((npc) => npc.id === id) : state.npcs)
      }
      if (path === 'npc_notes') return json(state.npcNotes)
      if (path === 'scenes') return json(state.scenes)
      if (path === 'scene_master_notes') return json(state.sceneNotes)
      if (path === 'scene_history_snapshots') return json(state.snapshots)
      if (path === 'scene_photos') return json(state.photos)
      if (path === 'scene_npcs') return json(state.sceneNpcs)
      if (path === 'scene_npc_ambush') return json(state.ambushes)
    }

    if (path === 'scenes' && method === 'POST') {
      state.sceneInserts += 1
      const body = request.postDataJSON() as Partial<MockState['scenes'][number]>
      const created = {
        id: `scene-new-${state.sceneInserts}`,
        location_id: body.location_id ?? 'loc-1',
        selected_map_id: body.selected_map_id ?? null,
        title: body.title ?? 'Новая сцена',
        status: 'ready',
        scene_line_text: body.scene_line_text ?? '',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        completed_at: null,
      }
      state.scenes = [created, ...state.scenes]
      return json(created, 201)
    }

    if (path === 'scenes' && method === 'PATCH') {
      const id = url.searchParams.get('id')?.replace('eq.', '')
      const body = request.postDataJSON() as Partial<MockState['scenes'][number]>
      const updated = state.scenes.find((scene) => scene.id === id)
      if (!updated) return json({ code: 'PGRST116', message: 'Not found' }, 406)
      Object.assign(updated, body, { updated_at: new Date().toISOString() })
      return json(updated)
    }

    if (path === 'scene_master_notes' && method === 'POST') {
      if (state.failSceneNotes) {
        return json({ code: '400', message: 'Notes write failed' }, 400)
      }
      const body = request.postDataJSON() as { scene_id: string; content: string }
      const existing = state.sceneNotes.find((note) => note.scene_id === body.scene_id)
      if (existing) existing.content = body.content
      else state.sceneNotes.push(body)
      return json([], 201)
    }

    if (path === 'npc_notes' && method === 'POST') {
      const body = request.postDataJSON() as { npc_id: string; content: string }
      state.npcNotes = [...state.npcNotes.filter((note) => note.npc_id !== body.npc_id), body]
      return json([], 201)
    }

    if (path === 'rpc/save_scene_editor_npc' && method === 'POST') {
      const body = request.postDataJSON() as Record<string, string | number | null>
      if (!String(body.p_name).trim() && !String(body.p_alias).trim()) {
        return json({ code: '23514', message: 'Missing character name' }, 400)
      }
      const values = {
        name: String(body.p_name),
        alias: String(body.p_alias),
        occupation: String(body.p_occupation),
        sleep: Number(body.p_sleep),
        hunger: Number(body.p_hunger),
        physical: Number(body.p_physical),
        mental: Number(body.p_mental),
        updated_at: new Date().toISOString(),
      }
      const existing = state.npcs.find((npc) => npc.id === body.p_id)
      if (existing) return json(Object.assign(existing, values))
      const created = { id: `npc-${Date.now()}`, portrait_path: null, created_at: values.updated_at, ...values }
      state.npcs.push(created)
      return json(created)
    }

    if (path === 'npcs' && method === 'PATCH') {
      const id = url.searchParams.get('id')?.replace('eq.', '')
      const updated = state.npcs.find((npc) => npc.id === id)
      if (!updated) return json({ code: 'PGRST116', message: 'Not found' }, 406)
      const body = request.postDataJSON() as Partial<MockState['npcs'][number]>
      state.npcPatches.push(body)
      return json(Object.assign(updated, body))
    }

    if (path === 'scene_photos' && method === 'PATCH') {
      state.photoPatches += 1
      const id = url.searchParams.get('id')?.replace('eq.', '')
      const body = request.postDataJSON() as Partial<MockState['photos'][number]>
      await new Promise((resolve) => setTimeout(resolve, state.photoPatchDelayMs))
      const updated = state.photos.find((photo) => photo.id === id)
      if (!updated) return json({ code: 'PGRST116', message: 'Not found' }, 406)
      Object.assign(updated, body)
      return json(updated)
    }

    if (path === 'scene_npcs' && method === 'POST') {
      const body = request.postDataJSON() as { scene_id: string; npc_id: string }
      state.sceneNpcs.push(body)
      return json(body, 201)
    }

    if (path === 'rpc/set_npc_ambush' && method === 'POST') {
      const body = request.postDataJSON() as { p_scene_id: string; p_npc_id: string; p_ambush: boolean }
      const isOther = (row: { scene_id: string; npc_id: string }) =>
        row.scene_id !== body.p_scene_id || row.npc_id !== body.p_npc_id
      const pair = { scene_id: body.p_scene_id, npc_id: body.p_npc_id }
      state.ambushes = state.ambushes.filter(isOther)
      if (body.p_ambush) {
        state.ambushes.push(pair)
        state.sceneNpcs = [...state.sceneNpcs.filter(isOther), pair]
      }
      return route.fulfill({ status: 204 })
    }

    if (path === 'scene_npcs' && method === 'DELETE') {
      const sceneId = url.searchParams.get('scene_id')?.replace('eq.', '')
      const npcId = url.searchParams.get('npc_id')?.replace('eq.', '')
      state.sceneNpcs = state.sceneNpcs.filter((row) => !(row.scene_id === sceneId && row.npc_id === npcId))
      return json([])
    }

    if (path === 'rpc/set_location_map_access' && method === 'POST') {
      const body = request.postDataJSON() as { p_map_id: string; p_is_open: boolean }
      const map = state.maps.find((item) => item.id === body.p_map_id)
      if (map) map.is_open_to_players = body.p_is_open
      return route.fulfill({ status: 204 })
    }

    if (path === 'rpc/restore_scene' && method === 'POST') {
      const body = request.postDataJSON() as { p_scene_id: string }
      const target = state.scenes.find((scene) => scene.id === body.p_scene_id)
      if (!target) return json({ code: 'P0002', message: 'Scene not found' }, 404)
      target.status = 'active'
      target.completed_at = null
      return json(body.p_scene_id)
    }

    if (path === 'rpc/delete_scene' && method === 'POST') {
      if (state.failDeleteActive) {
        return json({ code: '55000', message: 'An active scene cannot be deleted', details: '', hint: '' }, 400)
      }
      const body = request.postDataJSON() as { p_scene_id: string }
      state.scenes = state.scenes.filter((scene) => scene.id !== body.p_scene_id)
      return json(body.p_scene_id)
    }

    await route.continue()
  })

  await page.route(`${process.env.VITE_SUPABASE_URL!}/storage/v1/**`, async (route: Route) => {
    const request = route.request()
    const method = request.method()
    if (method === 'GET') {
      return route.fulfill({ status: 200, contentType: 'image/png', body: Buffer.from(TINY_PNG_BASE64, 'base64') })
    }
    if (method === 'POST') {
      if (request.url().includes('/object/list/')) return route.fulfill({ json: [] })
    }
    await route.continue()
  })
}

// 4 × 4 opaque red PNG
const TINY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAAEElEQVR4nGP4z8AARwzEcQCukw/x0F8jngAAAABJRU5ErkJggg=='

test('игрок не видит редактор по #/scene-editor даже до загрузки profileId', async ({ asPlayer }) => {
  await asPlayer.addInitScript(() => {
    localStorage.removeItem('questroom.profileId')
    sessionStorage.setItem('questroom-editor-mounted', 'false')
    new MutationObserver(() => {
      if (document.querySelector('[data-testid="scene-editor-screen"]')) {
        sessionStorage.setItem('questroom-editor-mounted', 'true')
      }
    }).observe(document, { childList: true, subtree: true })
  })

  await asPlayer.goto('./#/scene-editor')
  await expect(asPlayer.getByTestId('table-screen')).toBeVisible()
  await expect(asPlayer).toHaveURL(/#\/table$/)
  expect(await asPlayer.evaluate(() => sessionStorage.getItem('questroom-editor-mounted'))).toBe('false')
})

test('показатели NPC выставляются точками от 1 до 10 и сохраняются вместе с карточкой', async ({ asMaster }) => {
  const state = createMockState()
  await setupSceneEditorMocks(asMaster, state)

  await asMaster.goto('./#/scene-editor')
  await asMaster.getByTestId('scene-editor-tab-npcs').click()
  await asMaster.getByTestId('scene-editor-create-button').click()
  await asMaster.getByTestId('scene-editor-title-input').fill('Тестовый NPC')

  const sleep = asMaster.getByTestId('scene-editor-stat-sleep')
  await expect(sleep).toHaveAttribute('data-value', '10')
  await sleep.locator('[data-testid="stat-dot"][data-dot="3"]').click()
  await expect(sleep).toHaveAttribute('data-value', '3')

  await asMaster.getByTestId('scene-editor-save-button').click()
  await expect(asMaster.getByTestId('scene-editor-save-button')).toHaveAttribute('data-save-state', 'saved')
  expect(state.npcs.find((npc) => npc.name === 'Тестовый NPC')).toMatchObject({ sleep: 3, hunger: 10 })
})

test('список NPC стоит по алфавиту и не меняется от правки показателей', async ({ asMaster }) => {
  const state = createMockState()
  const [npc] = state.npcs
  // The way the base sends them: by ФИО alone, so an empty one comes first
  state.npcs = [
    { ...npc, id: 'npc-alias', name: '', alias: 'Яшма' },
    { ...npc, id: 'npc-b', name: 'Борис' },
    { ...npc, id: 'npc-a', name: 'алиса' },
  ]
  const sorted = ['npc-a', 'npc-b', 'npc-alias']
  await setupSceneEditorMocks(asMaster, state)
  await asMaster.goto('./#/scene-editor')
  await asMaster.getByTestId('scene-editor-tab-npcs').click()
  const items = asMaster.getByTestId('scene-editor-list-item')
  const order = () => items.evaluateAll((list) => list.map((item) => item.getAttribute('data-entry-id')))
  await expect.poll(order).toEqual(sorted)
  await asMaster.locator('[data-testid="scene-editor-list-item"][data-entry-id="npc-alias"]').click()
  await asMaster.locator('[data-testid="scene-editor-stat-sleep"] [data-dot="3"]').click()
  await expect(asMaster.getByTestId('scene-editor-save-button')).toHaveAttribute('data-save-state', 'saved')
  expect(state.npcs[0].sleep).toBe(3)
  expect(await order()).toEqual(sorted)
})

test('NPC сохраняется с одной кличкой, а без ФИО и клички — нет', async ({ asMaster }) => {
  const state = createMockState()
  await setupSceneEditorMocks(asMaster, state)

  await asMaster.goto('./#/scene-editor')
  await asMaster.getByTestId('scene-editor-tab-npcs').click()
  await asMaster.getByTestId('scene-editor-create-button').click()
  await asMaster.getByTestId('scene-editor-title-input').fill('   ')
  await expect(asMaster.getByTestId('scene-editor-save-button')).toBeDisabled()

  await asMaster.getByTestId('scene-editor-alias-input').fill('Кличка')
  await asMaster.getByTestId('scene-editor-save-button').click()
  await expect(asMaster.getByTestId('scene-editor-save-button')).toHaveAttribute('data-save-state', 'saved')
  expect(state.npcs.find((npc) => npc.alias === 'Кличка')).toMatchObject({ name: '' })
})

test('у сохранённого NPC меняются только настройки, а имя остаётся за досье', async ({ asMaster }) => {
  const state = createMockState()
  await setupSceneEditorMocks(asMaster, state)

  await asMaster.goto('./#/scene-editor')
  await asMaster.getByTestId('scene-editor-tab-npcs').click()
  await asMaster.locator('[data-testid="scene-editor-list-item"][data-entry-id="npc-1"]').click()
  await expect(asMaster.getByTestId('scene-editor-npc-name')).toHaveText('Сторож')
  await expect(asMaster.getByTestId('scene-editor-title-input')).toHaveCount(0)

  // Renamed in the dossier on another device: saving the settings must not bring the old name back
  state.npcs[0].name = 'Новое имя'
  await asMaster.locator('[data-testid="scene-editor-stat-sleep"] [data-dot="3"]').click()
  await expect(asMaster.getByTestId('scene-editor-npc-name')).toHaveText('Новое имя')
  expect(state.npcPatches).toEqual([{ sleep: 3, hunger: 7, physical: 6, mental: 9 }])

  // Notes typed just before leaving are saved, and the way back leads to the same NPC
  await asMaster.getByTestId('scene-editor-notes-input').fill('Новая заметка')
  await asMaster.getByTestId('scene-editor-open-dossier').click()
  await expect(asMaster).toHaveURL(/#\/characters$/)
  expect(state.npcNotes[0].content).toBe('Новая заметка')
  await asMaster.goBack()
  await expect(asMaster.getByTestId('scene-editor-npc-card')).toHaveAttribute('data-npc-id', 'npc-1')
})

test('повторное сохранение после ошибки записи заметок не создаёт дубликат сцены', async ({ asMaster }) => {
  const state = createMockState()
  state.failSceneNotes = true
  await setupSceneEditorMocks(asMaster, state)

  await asMaster.goto('./#/scene-editor')
  await asMaster.getByTestId('scene-editor-create-button').click()
  await asMaster.getByTestId('scene-editor-title-input').fill('Ночная площадь')
  await chooseLocation(asMaster, 'loc-1')
  await asMaster.getByTestId('scene-editor-notes-input').fill('Секретная заметка')
  await asMaster.getByTestId('scene-editor-save-button').click()

  await expect(asMaster.getByTestId('scene-editor-feedback')).toBeVisible()
  expect(state.sceneInserts).toBe(1)
  // Newly created scene is selected and actions are visible even though notes failed
  await expect(asMaster.getByTestId('scene-editor-start-button')).toBeVisible()

  const save = asMaster.getByTestId('scene-editor-save-button')
  await expect(save).toHaveAttribute('data-save-state', 'error')
  await expect(asMaster.getByTestId('saved-mark')).toHaveAttribute('data-visible', 'false')
  // The text typed last may still be on its way
  await asMaster.waitForTimeout(800)
  state.failSceneNotes = false
  await save.click()
  await expect(asMaster.getByTestId('scene-editor-feedback')).toBeHidden()
  await expect(asMaster.getByTestId('saved-mark')).toHaveAttribute('data-visible', 'true')
  await expect(asMaster.getByTestId('scene-editor-save-button')).toHaveAttribute('data-save-state', 'saved')
  expect(state.sceneInserts).toBe(1)
})

test('ошибка сохранения не пропадает, когда на столе сменилась сцена и список перечитался', async ({ asMaster }) => {
  const state = createMockState()
  state.failSceneNotes = true
  await setupSceneEditorMocks(asMaster, state)
  let sendTableState = () => {}
  const errorShown = new Promise<void>((resolve) => (sendTableState = resolve))
  await asMaster.route('**/rest/v1/table_state**', async (route) => {
    await errorShown
    const row = { id: 1, active_scene_id: 'scene-1', active_map_id: null, scene_line_text: '' }
    await route.fulfill({ json: { ...row, updated_at: new Date().toISOString() } })
  })

  await asMaster.goto('./#/scene-editor')
  await asMaster.getByTestId('scene-editor-create-button').click()
  await asMaster.getByTestId('scene-editor-title-input').fill('Сцена 3')
  await chooseLocation(asMaster, 'loc-1')
  await asMaster.getByTestId('scene-editor-notes-input').fill('Заметка')
  await asMaster.getByTestId('scene-editor-save-button').click()
  await expect(asMaster.getByTestId('scene-editor-feedback')).toBeVisible()

  const reread = asMaster.waitForResponse('**/rest/v1/scenes?**')
  sendTableState()
  await reread
  await asMaster.waitForLoadState('networkidle')
  await expect(asMaster.getByTestId('scene-editor-feedback')).toBeVisible()
})

test('ошибка reloadData после сохранения не скрывается', async ({ asMaster }) => {
  const state = createMockState()
  await setupSceneEditorMocks(asMaster, state)

  await asMaster.goto('./#/scene-editor')
  await asMaster.getByTestId('scene-editor-tab-npcs').click()
  await asMaster.getByTestId('scene-editor-create-button').click()
  await asMaster.getByTestId('scene-editor-title-input').fill('Новый NPC')

  state.failNextReload = true
  await asMaster.getByTestId('scene-editor-save-button').click()

  await expect(asMaster.getByTestId('scene-editor-feedback')).toBeVisible()
})

test('новую сцену создаёт только кнопка, дальше она сохраняется сама', async ({ asMaster }) => {
  const state = createMockState()
  await setupSceneEditorMocks(asMaster, state)
  await asMaster.goto('./#/scene-editor')
  await asMaster.getByTestId('scene-editor-create-button').click()
  const save = asMaster.getByTestId('scene-editor-save-button')
  await expect(save).toHaveAttribute('data-save-state', 'idle')
  await expect(save).toBeDisabled()
  await expect(asMaster.getByTestId('scene-editor-save-note')).toHaveCount(0)

  await asMaster.getByTestId('scene-editor-line-input').fill('Строка')
  await expect(asMaster.getByTestId('scene-editor-save-note')).toBeVisible()
  await expect(save).toBeDisabled()
  await expect(asMaster.getByTestId('scene-editor-discard-button')).toBeVisible()
  expect(state.sceneInserts).toBe(0)

  // Typed with a pause: the scene is made once, then renamed. The keyboard stays in the field
  const title = asMaster.getByTestId('scene-editor-title-input')
  await chooseLocation(asMaster, 'loc-1')
  await title.pressSequentially('Новая')
  await asMaster.getByTestId('scene-editor-line-input').focus()
  await asMaster.waitForTimeout(800)
  expect(state.sceneInserts).toBe(0)
  await save.click()
  await expect(save).toHaveAttribute('data-save-state', 'saved')
  await expect(save).toBeDisabled()
  await expect(asMaster.getByTestId('scene-editor-delete-button')).toBeVisible()
  await expect(asMaster.getByTestId('scene-editor-discard-button')).toHaveCount(0)
  await title.focus()
  await title.press('End')
  await asMaster.keyboard.type(' сцена')
  await expect(title).toHaveValue('Новая сцена')
  // What is left to save goes with the switch, without questions
  await asMaster.getByTestId('scene-editor-tab-npcs').click()
  await expect(asMaster.getByTestId('scene-editor-workspace')).toHaveAttribute('data-tab', 'npcs')
  await expect(asMaster.getByTestId('leave-dialog')).toHaveCount(0)
  expect(state.sceneInserts).toBe(1)
  expect(state.scenes[0]).toMatchObject({ title: 'Новая сцена', scene_line_text: 'Строка' })
})

test('новую сцену после ошибки создания повторяет только кнопка', async ({ asMaster }) => {
  const state = createMockState()
  await setupSceneEditorMocks(asMaster, state)
  let attempts = 0
  await asMaster.route('**/rest/v1/scenes?*', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback()
    attempts += 1
    if (attempts > 1) return route.fallback()
    await route.abort()
  })
  await asMaster.goto('./#/scene-editor')
  await asMaster.getByTestId('scene-editor-create-button').click()
  await asMaster.getByTestId('scene-editor-title-input').fill('Сцена')
  await chooseLocation(asMaster, 'loc-1')
  const save = asMaster.getByTestId('scene-editor-save-button')
  await save.click()
  await expect(save).toHaveAttribute('data-save-state', 'error')
  await asMaster.getByTestId('scene-editor-line-input').fill('Строка')
  await asMaster.getByTestId('scene-editor-notes-input').fill('Заметка')
  await asMaster.waitForTimeout(800)
  expect(attempts).toBe(1)
  await save.click()
  await expect(save).toHaveAttribute('data-save-state', 'saved')
  expect(attempts).toBe(2)
})

test('нового NPC создаёт только кнопка', async ({ asMaster }) => {
  const state = createMockState()
  await setupSceneEditorMocks(asMaster, state)
  await asMaster.goto('./#/scene-editor')
  await asMaster.getByTestId('scene-editor-tab-npcs').click()
  await asMaster.getByTestId('scene-editor-create-button').click()
  await asMaster.getByTestId('scene-editor-title-input').fill('Новый NPC')
  await asMaster.getByTestId('scene-editor-alias-input').fill('Кличка')
  await asMaster.getByTestId('scene-editor-notes-input').fill('Заметка')
  await asMaster.waitForTimeout(800)
  expect(state.npcs.filter((npc) => npc.name === 'Новый NPC')).toHaveLength(0)
  await asMaster.getByTestId('scene-editor-save-button').click()
  await expect(asMaster.getByTestId('scene-editor-npc-alias')).toHaveText('Кличка')
  await expect(asMaster.getByTestId('scene-editor-save-button')).toHaveAttribute('data-save-state', 'saved')
  expect(state.npcs.filter((npc) => npc.name === 'Новый NPC')).toHaveLength(1)
  expect(state.npcNotes.map((note) => note.content)).toContain('Заметка')
})

test('название, стёртое во время сохранения, не мешает уйти: сайт спрашивает', async ({ asMaster }) => {
  const state = createMockState()
  await setupSceneEditorMocks(asMaster, state)
  let finishSave = () => {}
  const saveMayFinish = new Promise<void>((resolve) => (finishSave = resolve))
  await asMaster.route('**/rest/v1/scenes?*', async (route) => {
    if (route.request().method() === 'PATCH') await saveMayFinish
    await route.fallback()
  })
  await asMaster.goto('./#/scene-editor')
  await asMaster.locator('[data-testid="scene-editor-list-item"][data-entry-id="scene-1"]').click()
  await asMaster.getByTestId('scene-editor-line-input').fill('Строка')
  await expect(asMaster.getByTestId('scene-editor-save-button')).toHaveAttribute('data-save-state', 'saving')
  await asMaster.getByTestId('scene-editor-title-input').fill('')
  await asMaster.getByTestId('header-materials-link').click()
  finishSave()
  await expect(asMaster.getByTestId('leave-dialog')).toBeVisible()
  await asMaster.getByTestId('leave-dialog-discard').click()
  await expect(asMaster.getByTestId('scene-editor-title-input')).toHaveValue('Сцена 1')
  expect(state.scenes[0].scene_line_text).toBe('Строка')
})

test('уход дописывает правку и срабатывает, даже если запись закончилась раньше шага назад', async ({ asMaster }) => {
  const state = createMockState()
  await setupSceneEditorMocks(asMaster, state)
  await asMaster.addInitScript(() => {
    const go = history.go.bind(history)
    history.go = (delta) => {
      if (delta && delta < 0) setTimeout(() => go(delta), 1000)
      else go(delta)
    }
  })
  await asMaster.goto('./#/scene-editor')
  await asMaster.locator('[data-testid="scene-editor-list-item"][data-entry-id="scene-1"]').click()
  await asMaster.getByTestId('scene-editor-line-input').fill('Строка')
  await asMaster.getByTestId('header-materials-link').click()
  await expect.poll(() => state.scenes[0].scene_line_text).toBe('Строка')
  await expect(asMaster.getByTestId('scene-editor-workspace')).toHaveCount(0)
  await expect(asMaster).toHaveURL(/#\/materials$/)

  // History stays as it was: one step back leads to the editor, and it can be left again
  await asMaster.goBack()
  await expect(asMaster.getByTestId('scene-editor-workspace')).toBeVisible()
  await asMaster.getByTestId('header-materials-link').click()
  await expect(asMaster.getByTestId('scene-editor-workspace')).toHaveCount(0)
})

test('текст, набранный, пока после записи перечитываются данные, сохраняется сам', async ({ asMaster }) => {
  const state = createMockState()
  await setupSceneEditorMocks(asMaster, state)
  await asMaster.goto('./#/scene-editor')
  await asMaster.locator('[data-testid="scene-editor-list-item"][data-entry-id="scene-1"]').click()
  let finishRead = () => {}
  const readMayFinish = new Promise<void>((resolve) => (finishRead = resolve))
  let isReading = false
  await asMaster.route('**/rest/v1/scenes?*', async (route) => {
    if (route.request().method() === 'GET') {
      isReading = true
      await readMayFinish
    }
    await route.fallback()
  })
  const line = asMaster.getByTestId('scene-editor-line-input')
  await line.fill('Раз')
  await expect.poll(() => isReading).toBe(true)
  await line.fill('Раз два')
  // Longer than the autosave delay: its timer has fired by the end of the read
  await asMaster.waitForTimeout(800)
  finishRead()
  await expect.poll(() => state.scenes[0].scene_line_text).toBe('Раз два')
  await expect(asMaster.getByTestId('scene-editor-save-button')).toHaveAttribute('data-save-state', 'saved')
})

for (const answer of ['до', 'после'] as const) {
  test(`NPC, добавленный во время перечитывания, остаётся в сцене: ответ ${answer} его конца`, async ({ asMaster }) => {
    const state = createMockState()
    await setupSceneEditorMocks(asMaster, state)
    await asMaster.goto('./#/scene-editor')
    await asMaster.locator('[data-testid="scene-editor-list-item"][data-entry-id="scene-1"]').click()
    let finishRead = () => {}
    const readMayFinish = new Promise<void>((resolve) => (finishRead = resolve))
    let finishWrite = () => {}
    const writeMayFinish = new Promise<void>((resolve) => (finishWrite = resolve))
    let reads = 0
    let writes = 0
    await asMaster.route('**/rest/v1/scene_npcs?*', async (route) => {
      if (route.request().method() === 'GET') {
        reads += 1
        // The first read answers with what the base had before the write
        if (reads === 1) {
          await readMayFinish
          return route.fulfill({ json: [] })
        }
      }
      return route.fallback()
    })
    await asMaster.route('**/rest/v1/scene_npcs*', async (route) => {
      if (route.request().method() === 'POST') {
        writes += 1
        await writeMayFinish
      }
      return route.fallback()
    })
    await asMaster.getByTestId('scene-editor-notes-input').fill('Заметка')
    await expect.poll(() => reads).toBe(1)
    await asMaster.getByTestId('scene-editor-npc-menu-button').click()
    await asMaster.getByTestId('scene-editor-npc-option').click()
    await expect.poll(() => writes).toBe(1)
    const save = asMaster.getByTestId('scene-editor-save-button')
    if (answer === 'до') {
      finishWrite()
      await expect.poll(() => state.sceneNpcs.length).toBe(1)
      finishRead()
      await expect(save).toHaveAttribute('data-save-state', 'saved')
    } else {
      finishRead()
      await asMaster.waitForTimeout(300)
      finishWrite()
      await expect.poll(() => state.sceneNpcs.length).toBe(1)
      await expect(save).toHaveAttribute('data-save-state', 'saved')
    }
    await expect(asMaster.getByTestId('scene-editor-npc-pill')).toHaveCount(1)
  })
}

test('пока запись создаётся, черновик не отменить, а ФИО и кличку NPC не изменить', async ({ asMaster }) => {
  const state = createMockState()
  await setupSceneEditorMocks(asMaster, state)
  let finishSave = () => {}
  const saveMayFinish = new Promise<void>((resolve) => (finishSave = resolve))
  await asMaster.route('**/rpc/save_scene_editor_npc', async (route) => {
    await saveMayFinish
    await route.fallback()
  })
  await asMaster.goto('./#/scene-editor')
  await asMaster.getByTestId('scene-editor-tab-npcs').click()
  await asMaster.getByTestId('scene-editor-create-button').click()
  await asMaster.getByTestId('scene-editor-title-input').fill('Имя NPC')
  await asMaster.getByTestId('scene-editor-save-button').click()
  await expect(asMaster.getByTestId('scene-editor-discard-button')).toBeDisabled()
  await expect(asMaster.getByTestId('scene-editor-alias-input')).not.toBeEditable()
  finishSave()
  await expect(asMaster.getByTestId('scene-editor-npc-card')).toBeVisible()
  await expect(asMaster.getByTestId('scene-editor-delete-button')).toBeEnabled()
})

test('ошибка сервера не отображается как обрыв связи', async ({ asMaster }) => {
  const state = createMockState()
  state.failDeleteActive = true
  await setupSceneEditorMocks(asMaster, state)

  await asMaster.goto('./#/scene-editor')
  await asMaster.getByTestId('scene-editor-list-item').first().click()
  await asMaster.getByTestId('scene-editor-delete-button').click()
  await asMaster.getByTestId('scene-editor-delete-button').click()

  const feedback = asMaster.getByTestId('scene-editor-feedback')
  await expect(feedback).toBeVisible()
  await expect(feedback).toContainText('Активную сцену нельзя удалить')
  await expect(feedback).not.toContainText('Не удалось связаться с базой данных')
})

test('несохранённые правки защищены вопросом при переключении, отмене и уходе, а валидные поля автосохраняются', async ({
  asMaster,
}) => {
  const state = createMockState()
  await setupSceneEditorMocks(asMaster, state)

  await asMaster.goto('./#/scene-editor')
  await asMaster.getByTestId('scene-editor-list-item').first().click()

  // Autosave on edit
  await asMaster.getByTestId('scene-editor-line-input').fill('Обновлённая строка сцены')
  await expect(asMaster.getByTestId('scene-editor-save-button')).toHaveAttribute('data-save-state', 'saved')
  expect(state.scenes[0].scene_line_text).toBe('Обновлённая строка сцены')

  // Unsaved draft with missing required title: switching tab or discarding asks confirmation
  await asMaster.getByTestId('scene-editor-create-button').click()
  await asMaster.getByTestId('scene-editor-notes-input').fill('Важная заметка без названия')

  await asMaster.getByTestId('scene-editor-tab-npcs').click()
  await expect(asMaster.getByTestId('leave-dialog')).toBeVisible()
  await asMaster.getByTestId('leave-dialog-stay').click()
  await expect(asMaster.getByTestId('leave-dialog')).toBeHidden()
  await expect(asMaster.getByTestId('scene-editor-notes-input')).toHaveValue('Важная заметка без названия')

  // Discard button asks confirmation too
  await asMaster.getByTestId('scene-editor-discard-button').click()
  await expect(asMaster.getByTestId('leave-dialog')).toBeVisible()
  await asMaster.getByTestId('leave-dialog-stay').click()
  await expect(asMaster.getByTestId('scene-editor-notes-input')).toHaveValue('Важная заметка без названия')

  // Leaving route via header link asks confirmation; discarding stays in the editor, the next click leaves
  await asMaster.locator('a[href="#/table"]').first().click()
  await expect(asMaster.getByTestId('leave-dialog')).toBeVisible()
  await asMaster.getByTestId('leave-dialog-discard').click()
  await expect(asMaster.getByTestId('leave-dialog')).toBeHidden()
  await expect(asMaster.getByTestId('scene-editor-workspace')).toBeVisible()
  await expect(asMaster).toHaveURL(/#\/scene-editor$/)
  await asMaster.locator('a[href="#/table"]').first().click()
  await expect(asMaster.getByTestId('table-screen')).toBeVisible()
})

test('«Открыть досье» дожидается начатого сохранения и ни о чём не спрашивает', async ({ asMaster }) => {
  const state = createMockState()
  await setupSceneEditorMocks(asMaster, state)
  await asMaster.goto('./#/scene-editor')
  await asMaster.getByTestId('scene-editor-tab-npcs').click()
  await asMaster.locator('[data-testid="scene-editor-list-item"][data-entry-id="npc-1"]').click()
  // The save itself is quick, reading the lists again after it is not
  let reading = () => {}
  const readStarted = new Promise<void>((resolve) => (reading = resolve))
  await asMaster.route('**/rest/v1/scenes?*', async (route) => {
    reading()
    await new Promise((resolve) => setTimeout(resolve, 1000))
    await route.fallback()
  })
  await asMaster.locator('[data-testid="scene-editor-stat-sleep"] [data-dot="3"]').click()
  await readStarted
  await asMaster.getByTestId('scene-editor-open-dossier').click()
  await expect(asMaster).toHaveURL(/#\/characters$/)
  await expect(asMaster.getByTestId('leave-dialog')).toHaveCount(0)
  expect(state.npcPatches).toHaveLength(1)
})

test('NPC из завершённой сцены правится, а история показывает его снимок', async ({ asMaster }) => {
  const state = createMockState()
  state.sceneNpcs.push({ scene_id: 'scene-2', npc_id: 'npc-1' })
  state.snapshots.push({
    scene_id: 'scene-2',
    created_at: new Date().toISOString(),
    snapshot: {
      location: { id: 'loc-2', title: 'Старый пирс' },
      selected_map: null,
      npcs: [{ npc_id: 'npc-1', npc: { id: 'npc-1', name: 'Сторож тогда', alias: '', portrait_path: null } }],
    },
  })
  await setupSceneEditorMocks(asMaster, state)

  await asMaster.goto('./#/scene-editor')
  await asMaster.getByTestId('scene-editor-tab-npcs').click()
  await asMaster.locator('[data-testid="scene-editor-list-item"][data-entry-id="npc-1"]').click()
  await expect(asMaster.getByTestId('scene-editor-npc-name')).toHaveText('Сторож')
  await expect(asMaster.getByTestId('scene-editor-delete-button')).toBeEnabled()
  await asMaster.locator('[data-testid="scene-editor-stat-sleep"] [data-dot="2"]').click()
  await expect.poll(() => state.npcs.find((npc) => npc.id === 'npc-1')?.sleep).toBe(2)

  await asMaster.getByTestId('scene-editor-tab-history').click()
  await asMaster.locator('[data-testid="scene-editor-list-item"][data-entry-id="scene-2"]').click()
  await expect(asMaster.locator('[data-testid="scene-editor-history-npc"][data-npc-id="npc-1"]')).toContainText(
    'Сторож тогда',
  )
})

test('восстановление сцены сбрасывает поиск истории и оставляет сцену видимой в списке', async ({ asMaster }) => {
  const state = createMockState()
  await setupSceneEditorMocks(asMaster, state)

  await asMaster.goto('./#/scene-editor')
  await asMaster.getByTestId('scene-editor-tab-history').click()
  await asMaster.getByTestId('scene-editor-search-input').fill('Прошлая')
  await asMaster.getByTestId('scene-editor-list-item').first().click()
  await asMaster.getByTestId('scene-editor-restore-button').click()

  await expect(asMaster.getByTestId('scene-editor-tab-scenes')).toHaveAttribute('aria-selected', 'true')
  await expect(asMaster.getByTestId('scene-editor-search-input')).toHaveValue('')
  const restoredItem = asMaster.locator('[data-testid="scene-editor-list-item"][data-entry-id="scene-2"]')
  await expect(restoredItem).toBeVisible()
  await expect(restoredItem).toHaveAttribute('data-status', 'active')
})

test('локации показаны частями, своя стоит первой и не прыгает от нажатия, у новой сцены локации ещё нет', async ({
  asMaster,
}) => {
  const state = createMockState()
  const [first] = state.locations
  for (let n = 3; n <= 30; n++) state.locations.push({ ...first, id: `loc-${n}`, title: `Локация ${n}` })
  state.scenes[0].location_id = 'loc-30'
  await setupSceneEditorMocks(asMaster, state)

  await asMaster.goto('./#/scene-editor')
  await asMaster.locator('[data-testid="scene-editor-list-item"][data-entry-id="scene-1"]').click()
  const options = asMaster.getByTestId('scene-editor-location-option')
  await expect(options).toHaveCount(12)
  await expect(options.first()).toHaveAttribute('data-location-id', 'loc-30')
  await expect(options.first()).toHaveAttribute('aria-checked', 'true')

  const more = asMaster.getByTestId('scene-editor-more-locations')
  await more.click()
  await expect(options).toHaveCount(24)
  const { height } = (await asMaster.getByTestId('scene-editor-players').boundingBox())!
  await more.click()
  await expect(options).toHaveCount(30)
  await expect(more).toHaveCount(0)
  expect((await asMaster.getByTestId('scene-editor-players').boundingBox())!.height).toBe(height)

  await chooseLocation(asMaster, 'loc-20')
  await expect(locationOption(asMaster, 'loc-20')).toHaveAttribute('aria-checked', 'true')
  await expect(options.first()).toHaveAttribute('data-location-id', 'loc-30')
  await expect(options).toHaveCount(30)
  await expect.poll(() => state.scenes[0].location_id).toBe('loc-20')

  await asMaster.getByTestId('scene-editor-create-button').click()
  await expect(options).toHaveCount(12)
  await expect(options.first()).toHaveAttribute('data-location-id', 'loc-1')
  await expect(asMaster.locator('[data-testid="scene-editor-location-option"][aria-checked="true"]')).toHaveCount(0)
})

test('при смене локации выбирается её первая карта, а сводка NPC не показывает состав сцены', async ({ asMaster }) => {
  const state = createMockState()
  await setupSceneEditorMocks(asMaster, state)

  await asMaster.goto('./#/scene-editor')
  await asMaster.getByTestId('scene-editor-create-button').click()
  await chooseLocation(asMaster, 'loc-2')
  const pier = asMaster.locator('[data-testid="scene-editor-map-option"][data-map-id="map-2"]')
  await expect(pier).toHaveAttribute('aria-checked', 'true')
  await asMaster.locator('[data-testid="scene-editor-map-option"][data-map-id=""]').click()
  await expect(pier).toHaveAttribute('aria-checked', 'false')

  await asMaster.getByTestId('scene-editor-tab-npcs').click()
  await asMaster.getByTestId('leave-dialog-discard').click()
  await asMaster.getByTestId('scene-editor-create-button').click()
  await expect(asMaster.getByTestId('scene-editor-summary-composition')).not.toContainText('карт')
  await expect(asMaster.getByTestId('scene-editor-summary-preview')).toHaveCount(0)
})

// A map in the location of the first scene, chosen in it
function chooseMap(state: MockState) {
  state.maps.push({ ...state.maps[0], id: 'map-1', location_id: 'loc-1', label: 'Вход' })
  state.scenes[0].selected_map_id = 'map-1'
}

test('глаз карты меняет её общий доступ, а не сцену', async ({ asMaster }) => {
  const state = createMockState()
  chooseMap(state)
  await setupSceneEditorMocks(asMaster, state)

  await asMaster.goto('./#/scene-editor')
  await asMaster.locator('[data-testid="scene-editor-list-item"][data-entry-id="scene-1"]').click()
  const visibility = asMaster.getByTestId('scene-editor-map-visibility')
  await expect(visibility).toHaveAttribute('aria-pressed', 'false')
  await visibility.click()
  await expect(visibility).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(() => state.maps.find((map) => map.id === 'map-1')?.is_open_to_players).toBe(true)

  // The access belongs to the map: the eye stays when the scene has another one or none
  await asMaster.getByTestId('scene-editor-map-option').first().click()
  await expect(visibility).toHaveAttribute('aria-pressed', 'true')
  await visibility.click()
  await expect.poll(() => state.maps.find((map) => map.id === 'map-1')?.is_open_to_players).toBe(false)
  // A scene in preparation does not open the map it takes
  await asMaster.getByTestId('scene-editor-map-option').nth(1).click()
  await expect.poll(() => state.scenes.find((scene) => scene.id === 'scene-1')?.selected_map_id).toBe('map-1')
  await expect(visibility).toHaveAttribute('aria-pressed', 'false')
})

test('у сцены на столе другая локация показывает игрокам свою карту', async ({ asMaster }) => {
  const state = createMockState()
  chooseMap(state)
  Object.assign(
    state.scenes.find((item) => item.id === 'scene-1')!,
    { status: 'active' },
  )
  await setupSceneEditorMocks(asMaster, state)

  await asMaster.goto('./#/scene-editor')
  await asMaster.locator('[data-testid="scene-editor-list-item"][data-entry-id="scene-1"]').click()
  await expect(asMaster.getByTestId('scene-editor-map-visibility')).toHaveAttribute('aria-pressed', 'false')
  await chooseLocation(asMaster, 'loc-2')
  await expect(asMaster.getByTestId('scene-editor-map-visibility')).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(() => state.maps.find((map) => map.location_id === 'loc-2')?.is_open_to_players).toBe(true)
  expect(state.maps.find((map) => map.id === 'map-1')?.is_open_to_players).toBe(false)
})

test('удаление сцены срабатывает только со второго нажатия', async ({ asMaster }) => {
  const state = createMockState()
  await setupSceneEditorMocks(asMaster, state)

  await asMaster.goto('./#/scene-editor')
  await asMaster.locator('[data-testid="scene-editor-list-item"][data-entry-id="scene-1"]').click()
  const deleteButton = asMaster.getByTestId('scene-editor-delete-button')
  await deleteButton.click()
  await expect(deleteButton).toHaveAttribute('data-armed', 'true')
  expect(state.scenes.some((scene) => scene.id === 'scene-1')).toBe(true)

  await deleteButton.click()
  await expect(asMaster.locator('[data-testid="scene-editor-list-item"][data-entry-id="scene-1"]')).toHaveCount(0)
  expect(state.scenes.some((scene) => scene.id === 'scene-1')).toBe(false)
})

test('NPC добавляется на сцену из базы и убирается крестиком', async ({ asMaster }) => {
  const state = createMockState()
  await setupSceneEditorMocks(asMaster, state)

  await asMaster.goto('./#/scene-editor')
  await asMaster.locator('[data-testid="scene-editor-list-item"][data-entry-id="scene-1"]').click()
  await asMaster.getByTestId('scene-editor-npc-menu-button').click()
  await asMaster.locator('[data-testid="scene-editor-npc-option"][data-npc-id="npc-1"]').click()

  const pill = asMaster.locator('[data-testid="scene-editor-npc-pill"][data-npc-id="npc-1"]')
  await expect(pill).toBeVisible()
  await expect.poll(() => state.sceneNpcs).toEqual([{ scene_id: 'scene-1', npc_id: 'npc-1' }])

  await pill.getByTestId('scene-editor-npc-remove').click()
  await expect(pill).toHaveCount(0)
  await expect.poll(() => state.sceneNpcs).toEqual([])
})

test('новый NPC сохраняется один раз, без повторных запросов', async ({ asMaster }) => {
  const state = createMockState()
  await setupSceneEditorMocks(asMaster, state)
  let npcWrites = 0
  asMaster.on('request', (req) => {
    if (req.url().includes('npcs?id=') || req.url().includes('/rpc/save_scene_editor_npc')) npcWrites += 1
  })

  await asMaster.goto('./#/scene-editor')
  await asMaster.getByTestId('scene-editor-tab-npcs').click()
  await asMaster.getByTestId('scene-editor-create-button').click()
  await asMaster.getByTestId('scene-editor-title-input').fill('Новый NPC')
  await asMaster.getByTestId('scene-editor-save-button').click()

  await expect(asMaster.getByTestId('scene-editor-save-button')).toHaveAttribute('data-save-state', 'saved')
  await asMaster.waitForTimeout(1000)
  expect(npcWrites).toBe(1)
  await asMaster.getByTestId('scene-editor-tab-scenes').click()
  await expect(asMaster.getByTestId('leave-dialog')).toBeHidden()
})

test('«Выйти» с несохранёнными правками спрашивает, а не закрывает сессию', async ({ asMaster }) => {
  const state = createMockState()
  await setupSceneEditorMocks(asMaster, state)

  await asMaster.goto('./#/scene-editor')
  await asMaster.getByTestId('scene-editor-create-button').click()
  await asMaster.getByTestId('scene-editor-notes-input').fill('Заметка без названия')

  await asMaster.getByTestId('logout-button').click()
  await expect(asMaster.getByTestId('leave-dialog')).toBeVisible()
  await asMaster.getByTestId('leave-dialog-stay').click()
  await expect(asMaster.getByTestId('scene-editor-notes-input')).toHaveValue('Заметка без названия')
  await expect(asMaster).toHaveURL(/#\/scene-editor$/)
})

test('«Назад» с несохранёнными правками спрашивает и не портит историю', async ({ asMaster }) => {
  const state = createMockState()
  await setupSceneEditorMocks(asMaster, state)

  await asMaster.goto('./#/table')
  await asMaster.getByTestId('header-scene-editor-link').click()
  await expect(asMaster.getByTestId('scene-editor-workspace')).toBeVisible()
  await asMaster.getByTestId('scene-editor-create-button').click()
  await asMaster.getByTestId('scene-editor-notes-input').fill('Заметка без названия')

  await asMaster.goBack()
  await expect(asMaster.getByTestId('leave-dialog')).toBeVisible()
  await asMaster.getByTestId('leave-dialog-stay').click()
  await expect(asMaster).toHaveURL(/#\/scene-editor$/)

  // The table entry is still behind the editor: a second Back asks again, discarding stays in the editor
  await asMaster.goBack()
  await expect(asMaster.getByTestId('leave-dialog')).toBeVisible()
  await asMaster.getByTestId('leave-dialog-discard').click()
  await expect(asMaster.getByTestId('leave-dialog')).toBeHidden()
  await expect(asMaster).toHaveURL(/#\/scene-editor$/)

  // Nothing is unsaved now: Back leaves without asking
  await asMaster.goBack()
  await expect(asMaster.getByTestId('table-screen')).toBeVisible()
  await expect(asMaster).toHaveURL(/#\/table$/)
})

test('«Назад» на запись из прошлой загрузки страницы спрашивает без системного диалога', async ({ asMaster }) => {
  const state = createMockState()
  await setupSceneEditorMocks(asMaster, state)
  let beforeUnloadDialogs = 0
  asMaster.on('dialog', (dialog) => {
    if (dialog.type() === 'beforeunload') beforeUnloadDialogs += 1
    void dialog.dismiss()
  })

  await asMaster.goto('./#/table')
  // An entry without router state, as left by an older build or another page load
  await asMaster.evaluate(() => history.replaceState(null, ''))
  await asMaster.getByTestId('header-scene-editor-link').click()
  await asMaster.reload()
  await asMaster.getByTestId('scene-editor-create-button').click()
  await asMaster.getByTestId('scene-editor-notes-input').fill('Заметка без названия')

  await asMaster.goBack()
  await expect(asMaster.getByTestId('leave-dialog')).toBeVisible()
  await expect(asMaster).toHaveURL(/#\/scene-editor$/)
  expect(beforeUnloadDialogs).toBe(0)
})

test('правка, набранная во время копирования, остаётся в исходной сцене, а уход дожидается копии', async ({
  asMaster,
}) => {
  const state = createMockState()
  await setupSceneEditorMocks(asMaster, state)
  let sendCopy = () => {}
  const released = new Promise<void>((resolve) => (sendCopy = resolve))
  await asMaster.route('**/rest/v1/rpc/copy_scene', async (route) => {
    await released
    const source = state.scenes.find((scene) => scene.id === 'scene-1')!
    state.scenes.push({ ...source, id: 'scene-copy', title: 'Сцена 1 (копия)' })
    await route.fulfill({ json: { scene_id: 'scene-copy', missing_map: null, missing_npcs: [] } })
  })

  await asMaster.goto('./#/scene-editor')
  await asMaster.locator('[data-testid="scene-editor-list-item"][data-entry-id="scene-1"]').click()
  await asMaster.getByTestId('scene-editor-copy-button').click()
  await asMaster.getByTestId('scene-editor-notes-input').fill('Набрано во время копирования')
  await asMaster.getByTestId('header-characters-link').click()
  await expect(asMaster.getByTestId('scene-editor-notes-input')).toBeVisible()
  sendCopy()
  await expect(asMaster.getByTestId('scene-editor-notes-input')).toHaveCount(0)
  await expect(asMaster.getByTestId('character-catalog')).toBeVisible()
  expect(state.sceneNotes.find((note) => note.scene_id === 'scene-1')?.content).toBe('Набрано во время копирования')
})

test('подпись фото и «Скрыть от игроков» сразу после неё сохраняются обе, без лишних запросов', async ({
  asMaster,
}) => {
  const state = createMockState()
  state.photos = [
    {
      id: 'photo-1',
      scene_id: 'scene-1',
      storage_path: 'scenes/scene-1/photo-1.webp',
      caption: 'Старая подпись',
      hidden: false,
      sort_order: 0,
      created_at: '2026-12-17T12:00:00.000Z',
    },
  ]
  // A slow caption save used to lock the editor and swallow the click on the visibility button
  state.photoPatchDelayMs = 400
  await setupSceneEditorMocks(asMaster, state)

  await asMaster.goto('./#/scene-editor')
  await asMaster.locator('[data-testid="scene-editor-list-item"][data-entry-id="scene-1"]').click()
  const photo = asMaster.locator('[data-testid="scene-editor-photo"][data-photo-id="photo-1"]')

  // Blur without a change sends nothing
  await photo.getByTestId('scene-editor-photo-caption').focus()
  await photo.getByTestId('scene-editor-photo-caption').blur()

  await photo.getByTestId('scene-editor-photo-caption').fill('Пустой зал')
  await photo.getByTestId('scene-editor-photo-visibility').click()

  await expect(photo).toHaveAttribute('data-hidden', 'true')
  expect(state.photos[0]).toMatchObject({ caption: 'Пустой зал', hidden: true })
  expect(state.photoPatches).toBe(2)
})

const PHOTO_1 = {
  id: 'photo-1',
  scene_id: 'scene-1',
  storage_path: 'scenes/scene-1/photo-1.webp',
  caption: 'Фото 1',
  hidden: false,
  sort_order: 0,
  created_at: '2026-12-17T12:00:00.000Z',
}

// The thumbnail arrives only when the returned function is called
async function holdThumbnails(page: Page) {
  let release = () => {}
  const released = new Promise<void>((resolve) => (release = resolve))
  await page.route(`${process.env.VITE_SUPABASE_URL!}/storage/v1/object/**`, async (route) => {
    if (route.request().method() === 'GET') await released
    await route.fallback()
  })
  return release
}

async function openCaption(page: Page) {
  await page.goto('./#/scene-editor')
  await page.locator('[data-testid="scene-editor-list-item"][data-entry-id="scene-1"]').click()
  const card = page.getByTestId('scene-editor-photo')
  return { card, input: card.getByTestId('scene-editor-photo-caption') }
}

test('набранная подпись фото не сбрасывается, когда догружается миниатюра', async ({ asMaster }) => {
  const state = createMockState()
  state.photos = [{ ...PHOTO_1 }]
  await setupSceneEditorMocks(asMaster, state)
  const releaseThumbnails = await holdThumbnails(asMaster)

  const { card, input } = await openCaption(asMaster)
  await input.fill('Новая подпись')
  await expect(card.locator('img')).toHaveCount(0)
  releaseThumbnails()
  await expect(card.locator('img')).toHaveCount(1)
  await expect(input).toHaveValue('Новая подпись')

  await input.blur()
  await expect.poll(() => state.photos[0].caption).toBe('Новая подпись')
  await expect(input).toHaveValue('Новая подпись')
})

test('подпись фото, которую правят во время сохранения, не сбрасывается', async ({ asMaster }) => {
  const state = createMockState()
  state.photos = [{ ...PHOTO_1 }]
  state.photoPatchDelayMs = 400
  await setupSceneEditorMocks(asMaster, state)

  const { card, input } = await openCaption(asMaster)
  await input.fill('Первая')
  await input.blur()
  await input.fill('Вторая')
  await expect.poll(() => state.photos[0].caption).toBe('Первая')
  // The delete button names the stored caption: the saved row has reached the form
  await expect(card.getByTestId('scene-editor-photo-delete')).toHaveAttribute('aria-label', /Первая/)
  await expect(input).toHaveValue('Вторая')

  // Spaces around the text are not kept, in the base or in the field
  await input.fill('  Вторая ')
  await input.blur()
  await expect(input).toHaveValue('Вторая')
  expect(state.photos[0].caption).toBe('Вторая')
})

test('prepareImage укладывает вытянутое изображение в лимит и не сжимает сторону до нуля', async ({ asMaster }) => {
  await asMaster.goto('./#/table')
  const result = await asMaster.evaluate(async (modulePath) => {
    const { prepareImage } = (await import(
      /* @vite-ignore */ modulePath
    )) as typeof import('../src/lib/features/scene-editor/image-processing.ts')
    // Random noise barely compresses, so the size loop has to shrink a 2 px high strip
    const canvas = document.createElement('canvas')
    canvas.width = 3000
    canvas.height = 2
    const context = canvas.getContext('2d')!
    const pixels = context.createImageData(3000, 2)
    for (let index = 0; index < pixels.data.length; index += 1) pixels.data[index] = Math.random() * 255
    context.putImageData(pixels, 0, 0)
    const source = await new Promise<Blob>((resolve) => canvas.toBlob((blob) => resolve(blob!), 'image/png'))
    const prepared = await prepareImage(new File([source], 'strip.png', { type: 'image/png' }), {
      maxBytes: 1500,
      maxDimension: 3000,
    })
    const bitmap = await createImageBitmap(prepared)
    return { size: prepared.size, type: prepared.type, width: bitmap.width, height: bitmap.height }
  }, `${SITE_PATH}src/lib/features/scene-editor/image-processing.ts`)

  expect(result.size).toBeLessThanOrEqual(1500)
  expect(result.type).toMatch(/^image\/(webp|jpeg)$/)
  expect(result.height).toBeGreaterThanOrEqual(1)
  expect(result.width).toBeGreaterThan(result.height)
})

test('пока данные грузятся или не загрузились, редактор не пишет, что сцен нет', async ({ asMaster }) => {
  await setupSceneEditorMocks(asMaster, createMockState())
  const waiting: ((ok: boolean) => void)[] = []
  // «loading» is on the page before the request reaches the route: wait for the request itself
  const answer = async (ok: boolean) => {
    await expect.poll(() => waiting.length).toBeGreaterThan(0)
    waiting.shift()!(ok)
  }
  await asMaster.route('**/rest/v1/scenes*', async (route) => {
    // «Находки» of the master ask what is on the table in every section
    if (route.request().url().includes('shown_handout_id')) return route.fallback()
    const ok = await new Promise<boolean>((resolve) => waiting.push(resolve))
    if (ok) await route.fallback()
    else await route.fulfill({ status: 400, json: { code: 'XX000', message: 'Нет ответа' } })
  })
  const list = asMaster.getByTestId('scene-editor-list')

  await asMaster.goto('./#/scene-editor')
  await expect(list).toHaveAttribute('data-state', 'loading')
  await expect(asMaster.getByTestId('scene-editor-list-empty')).toHaveCount(0)
  await expect(asMaster.getByTestId('scene-editor-create-button')).toBeDisabled()

  await answer(false)
  await expect(list).toHaveAttribute('data-state', 'error')
  await expect(asMaster.getByTestId('scene-editor-list-empty')).toHaveCount(0)
  await asMaster.getByTestId('scene-editor-retry-button').click()
  await expect(list).toHaveAttribute('data-state', 'loading')
  await answer(true)
  await expect(list).toHaveAttribute('data-state', 'ready')
  await expect(asMaster.getByTestId('scene-editor-create-button')).toBeEnabled()
})

test('NPC ставят в сцену сразу в засаду и выводят из неё', async ({ asMaster }) => {
  const state = createMockState()
  await setupSceneEditorMocks(asMaster, state)
  await asMaster.goto('./#/scene-editor')
  await asMaster.locator('[data-testid="scene-editor-list-item"][data-entry-id="scene-1"]').click()

  await asMaster.getByTestId('scene-editor-npc-menu-button').click()
  await asMaster.getByTestId('scene-editor-npc-ambush').click()
  await asMaster.locator('[data-testid="scene-editor-npc-option"][data-npc-id="npc-1"]').click()
  const pair = { scene_id: 'scene-1', npc_id: 'npc-1' }
  await expect.poll(() => state.ambushes).toEqual([pair])
  expect(state.sceneNpcs).toEqual([pair])

  const toggle = asMaster
    .locator('[data-testid="scene-editor-npc-pill"][data-npc-id="npc-1"]')
    .getByTestId('scene-editor-npc-ambush-toggle')
  await expect(toggle).toHaveAttribute('aria-pressed', 'true')
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-pressed', 'false')
  await expect.poll(() => state.ambushes).toEqual([])
  expect(state.sceneNpcs).toEqual([pair])
})
