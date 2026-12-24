import { SITE_PATH } from '../src/game/game.ts'
import { test, expect } from './fixtures.ts'
import type { Page, Route } from '@playwright/test'

interface MockState {
  locations: { id: string; title: string; created_at: string }[]
  materials: { location_id: string; is_in_materials: boolean; is_open_to_players: boolean }[]
  maps: {
    id: string
    location_id: string
    label: string
    storage_path: string
    sort_order: number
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
    map_hidden: boolean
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
  mapPatchDelayMs: number
  uploadedPaths: string[]
  removedPaths: string[]
  failNextMapInsert: boolean
  failStorageRemove: boolean
  sceneInserts: number
  failNextSceneNotes: boolean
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
    materials: [],
    maps: [
      {
        id: 'map-2',
        location_id: 'loc-2',
        label: 'Пирс',
        storage_path: 'locations/loc-2/map-2.webp',
        sort_order: 0,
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
        map_hidden: false,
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
        map_hidden: false,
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
    mapPatchDelayMs: 0,
    uploadedPaths: [],
    removedPaths: [],
    failNextMapInsert: false,
    failStorageRemove: false,
    sceneInserts: 0,
    failNextSceneNotes: false,
    failNextReload: false,
    failDeleteActive: false,
  }
}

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
      if (path === 'location_materials') return json(state.materials)
      if (path === 'location_maps') return json(state.maps)
      if (path === 'location_photos') return json([])
      if (path === 'npcs') return json(state.npcs)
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
        map_hidden: body.map_hidden ?? false,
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
      if (state.failNextSceneNotes) {
        state.failNextSceneNotes = false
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

    if (path === 'locations' && method === 'POST') {
      const body = request.postDataJSON() as { title: string }
      const created = { id: `loc-${Date.now()}`, title: body.title, created_at: new Date().toISOString() }
      state.locations.push(created)
      return json(created, 201)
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

    if (path === 'location_maps' && method === 'POST') {
      if (state.failNextMapInsert) {
        state.failNextMapInsert = false
        return json({ code: '400', message: 'Map insert failed' }, 400)
      }
      const body = request.postDataJSON() as Omit<MockState['maps'][number], 'created_at'>
      const created = { ...body, created_at: new Date().toISOString() }
      state.maps.push(created)
      return json(created, 201)
    }

    if (path === 'location_maps' && method === 'PATCH') {
      const id = url.searchParams.get('id')?.replace('eq.', '')
      const body = request.postDataJSON() as Partial<MockState['maps'][number]>
      await new Promise((resolve) => setTimeout(resolve, state.mapPatchDelayMs))
      const updated = state.maps.find((map) => map.id === id)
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

    if (path === 'location_maps' && method === 'DELETE') {
      const id = url.searchParams.get('id')?.replace('eq.', '')
      state.maps = state.maps.filter((map) => map.id !== id)
      return json([])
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
      const objectPath = new URL(request.url()).pathname.replace(/^.*\/storage\/v1\/object\/[^/]+\//, '')
      state.uploadedPaths.push(objectPath)
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ Key: objectPath }) })
    }
    if (method === 'DELETE') {
      if (state.failStorageRemove) {
        return route.fulfill({ status: 400, contentType: 'application/json', body: '{"message":"Remove failed"}' })
      }
      const { prefixes } = request.postDataJSON() as { prefixes: string[] }
      state.removedPaths.push(...prefixes)
      return route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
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
  await expect(asMaster.getByTestId('scene-editor-save-state')).toHaveAttribute('data-save-state', 'saved')
  expect(state.npcs.find((npc) => npc.name === 'Тестовый NPC')).toMatchObject({ sleep: 3, hunger: 10 })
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
  await expect(asMaster.getByTestId('scene-editor-save-state')).toHaveAttribute('data-save-state', 'saved')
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
  state.failNextSceneNotes = true
  await setupSceneEditorMocks(asMaster, state)

  await asMaster.goto('./#/scene-editor')
  await asMaster.getByTestId('scene-editor-create-button').click()
  await asMaster.getByTestId('scene-editor-title-input').fill('Ночная площадь')
  await asMaster.getByTestId('scene-editor-notes-input').fill('Секретная заметка')
  await asMaster.getByTestId('scene-editor-save-button').click()

  await expect(asMaster.getByTestId('scene-editor-feedback')).toBeVisible()
  expect(state.sceneInserts).toBe(1)
  // Newly created scene is selected and actions are visible even though notes failed
  await expect(asMaster.getByTestId('scene-editor-start-button')).toBeVisible()

  await expect(asMaster.getByTestId('saved-mark')).toHaveAttribute('data-visible', 'false')
  await asMaster.getByTestId('scene-editor-save-button').click()
  await expect(asMaster.getByTestId('scene-editor-feedback')).toBeHidden()
  await expect(asMaster.getByTestId('saved-mark')).toHaveAttribute('data-visible', 'true')
  await expect(asMaster.getByTestId('scene-editor-save-state')).toContainText('Все изменения сохранены')
  expect(state.sceneInserts).toBe(1)
})

test('ошибка сохранения не пропадает, когда на столе сменилась сцена и список перечитался', async ({ asMaster }) => {
  const state = createMockState()
  state.failNextSceneNotes = true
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
  await asMaster.getByTestId('scene-editor-notes-input').fill('Заметка')
  await asMaster.getByTestId('scene-editor-save-button').click()
  await expect(asMaster.getByTestId('scene-editor-feedback')).toBeVisible()

  const reread = asMaster.waitForResponse('**/rest/v1/scenes?**')
  sendTableState()
  await reread
  await asMaster.waitForLoadState('networkidle')
  await expect(asMaster.getByTestId('scene-editor-feedback')).toBeVisible()
})

test('ошибка reloadData после сохранения не скрывается и не пишет «Все изменения сохранены»', async ({ asMaster }) => {
  const state = createMockState()
  await setupSceneEditorMocks(asMaster, state)

  await asMaster.goto('./#/scene-editor')
  await asMaster.getByTestId('scene-editor-tab-locations').click()
  await asMaster.getByTestId('scene-editor-create-button').click()
  await asMaster.getByTestId('scene-editor-title-input').fill('Заброшенный маяк')

  state.failNextReload = true
  await asMaster.getByTestId('scene-editor-save-button').click()

  await expect(asMaster.getByTestId('scene-editor-feedback')).toBeVisible()
  await expect(asMaster.getByTestId('scene-editor-save-state')).not.toContainText('Все изменения сохранены')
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
  await expect(asMaster.getByTestId('scene-editor-save-state')).toContainText('Все изменения сохранены')
  expect(state.scenes[0].scene_line_text).toBe('Обновлённая строка сцены')

  // Unsaved draft with missing required title: switching tab or discarding asks confirmation
  await asMaster.getByTestId('scene-editor-create-button').click()
  await asMaster.getByTestId('scene-editor-notes-input').fill('Важная заметка без названия')

  await asMaster.getByTestId('scene-editor-tab-locations').click()
  await expect(asMaster.getByTestId('scene-editor-confirm-overlay')).toBeVisible()
  await asMaster.getByTestId('scene-editor-confirm-cancel').click()
  await expect(asMaster.getByTestId('scene-editor-confirm-overlay')).toBeHidden()
  await expect(asMaster.getByTestId('scene-editor-notes-input')).toHaveValue('Важная заметка без названия')

  // Discard button asks confirmation too
  await asMaster.getByTestId('scene-editor-discard-button').click()
  await expect(asMaster.getByTestId('scene-editor-confirm-overlay')).toBeVisible()
  await asMaster.getByTestId('scene-editor-confirm-cancel').click()
  await expect(asMaster.getByTestId('scene-editor-notes-input')).toHaveValue('Важная заметка без названия')

  // Leaving route via header link asks confirmation; discarding stays in the editor, the next click leaves
  await asMaster.locator('a[href="#/table"]').first().click()
  await expect(asMaster.getByTestId('scene-editor-confirm-overlay')).toBeVisible()
  await asMaster.getByTestId('scene-editor-confirm-discard').click()
  await expect(asMaster.getByTestId('scene-editor-confirm-overlay')).toBeHidden()
  await expect(asMaster.getByTestId('scene-editor-screen')).toBeVisible()
  await expect(asMaster).toHaveURL(/#\/scene-editor$/)
  await asMaster.locator('a[href="#/table"]').first().click()
  await expect(asMaster.getByTestId('table-screen')).toBeVisible()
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

test('при смене локации выбирается её первая карта, а сводка NPC и локации не показывает состав сцены', async ({
  asMaster,
}) => {
  const state = createMockState()
  await setupSceneEditorMocks(asMaster, state)

  await asMaster.goto('./#/scene-editor')
  await asMaster.getByTestId('scene-editor-create-button').click()
  await asMaster.getByTestId('scene-editor-location-select').selectOption('loc-2')
  const pier = asMaster.locator('[data-testid="scene-editor-map-option"][data-map-id="map-2"]')
  await expect(pier).toHaveAttribute('aria-checked', 'true')
  await asMaster.locator('[data-testid="scene-editor-map-option"][data-map-id=""]').click()
  await expect(pier).toHaveAttribute('aria-checked', 'false')

  await asMaster.getByTestId('scene-editor-tab-npcs').click()
  await asMaster.getByTestId('scene-editor-confirm-discard').click()
  await asMaster.getByTestId('scene-editor-create-button').click()
  await expect(asMaster.getByTestId('scene-editor-summary-composition')).not.toContainText('карт')
  await expect(asMaster.getByTestId('scene-editor-summary-preview')).toHaveCount(0)

  await asMaster.getByTestId('scene-editor-tab-locations').click()
  await asMaster.getByTestId('scene-editor-list-item').first().click()
  await expect(asMaster.getByTestId('scene-editor-summary-composition')).not.toContainText('фото')
})

test('карта скрывается от игроков в настройках конкретной сцены', async ({ asMaster }) => {
  const state = createMockState()
  await setupSceneEditorMocks(asMaster, state)

  await asMaster.goto('./#/scene-editor')
  await asMaster.locator('[data-testid="scene-editor-list-item"][data-entry-id="scene-1"]').click()
  await asMaster.getByTestId('scene-editor-map-visibility').check()

  await expect.poll(() => state.scenes.find((scene) => scene.id === 'scene-1')?.map_hidden).toBe(true)

  // Hiding a scene in preparation is kept with another map
  await asMaster.getByTestId('scene-editor-map-option').first().click()
  await expect(asMaster.getByTestId('scene-editor-map-visibility')).toBeChecked()
})

test('у сцены на столе другая локация показывает игрокам свою карту, даже если прежняя скрыта', async ({
  asMaster,
}) => {
  const state = createMockState()
  const scene = state.scenes.find((item) => item.id === 'scene-1')!
  Object.assign(scene, { status: 'active', map_hidden: true })
  await setupSceneEditorMocks(asMaster, state)

  await asMaster.goto('./#/scene-editor')
  await asMaster.locator('[data-testid="scene-editor-list-item"][data-entry-id="scene-1"]').click()
  await expect(asMaster.getByTestId('scene-editor-map-visibility')).toBeChecked()
  await asMaster.getByTestId('scene-editor-location-select').selectOption('loc-2')
  await expect(asMaster.getByTestId('scene-editor-map-visibility')).not.toBeChecked()
  await expect.poll(() => state.scenes.find((item) => item.id === 'scene-1')?.map_hidden).toBe(false)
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

test('новая локация сохраняется один раз, без повторных запросов', async ({ asMaster }) => {
  const state = createMockState()
  await setupSceneEditorMocks(asMaster, state)
  let locationPatchCalls = 0
  asMaster.on('request', (req) => {
    if (req.url().includes('/rest/v1/locations') && req.method() === 'PATCH') locationPatchCalls += 1
  })

  await asMaster.goto('./#/scene-editor')
  await asMaster.getByTestId('scene-editor-tab-locations').click()
  await asMaster.getByTestId('scene-editor-create-button').click()
  await asMaster.getByTestId('scene-editor-title-input').fill('Заброшенный маяк')
  await asMaster.getByTestId('scene-editor-save-button').click()

  await expect(asMaster.getByTestId('scene-editor-save-state')).toContainText('Все изменения сохранены')
  await asMaster.waitForTimeout(1000)
  expect(locationPatchCalls).toBe(0)
  await asMaster.getByTestId('scene-editor-tab-scenes').click()
  await expect(asMaster.getByTestId('scene-editor-confirm-overlay')).toBeHidden()
})

test('«Выйти» с несохранёнными правками спрашивает, а не закрывает сессию', async ({ asMaster }) => {
  const state = createMockState()
  await setupSceneEditorMocks(asMaster, state)

  await asMaster.goto('./#/scene-editor')
  await asMaster.getByTestId('scene-editor-create-button').click()
  await asMaster.getByTestId('scene-editor-notes-input').fill('Заметка без названия')

  await asMaster.getByTestId('logout-button').click()
  await expect(asMaster.getByTestId('scene-editor-confirm-overlay')).toBeVisible()
  await asMaster.getByTestId('scene-editor-confirm-cancel').click()
  await expect(asMaster.getByTestId('scene-editor-notes-input')).toHaveValue('Заметка без названия')
  await expect(asMaster).toHaveURL(/#\/scene-editor$/)
})

test('«Назад» с несохранёнными правками спрашивает и не портит историю', async ({ asMaster }) => {
  const state = createMockState()
  await setupSceneEditorMocks(asMaster, state)

  await asMaster.goto('./#/table')
  await asMaster.getByTestId('header-scene-editor-link').click()
  await expect(asMaster.getByTestId('scene-editor-screen')).toBeVisible()
  await asMaster.getByTestId('scene-editor-create-button').click()
  await asMaster.getByTestId('scene-editor-notes-input').fill('Заметка без названия')

  await asMaster.goBack()
  await expect(asMaster.getByTestId('scene-editor-confirm-overlay')).toBeVisible()
  await asMaster.getByTestId('scene-editor-confirm-cancel').click()
  await expect(asMaster).toHaveURL(/#\/scene-editor$/)

  // The table entry is still behind the editor: a second Back asks again, discarding stays in the editor
  await asMaster.goBack()
  await expect(asMaster.getByTestId('scene-editor-confirm-overlay')).toBeVisible()
  await asMaster.getByTestId('scene-editor-confirm-discard').click()
  await expect(asMaster.getByTestId('scene-editor-confirm-overlay')).toBeHidden()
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
  await expect(asMaster.getByTestId('scene-editor-confirm-overlay')).toBeVisible()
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

for (const field of [
  { name: 'карты', tab: 'locations', entry: 'loc-2', card: 'scene-editor-map', input: 'scene-editor-map-label' },
  { name: 'фото', tab: 'scenes', entry: 'scene-1', card: 'scene-editor-photo', input: 'scene-editor-photo-caption' },
]) {
  async function openCaption(page: Page) {
    await page.goto('./#/scene-editor')
    await page.getByTestId(`scene-editor-tab-${field.tab}`).click()
    await page.locator(`[data-testid="scene-editor-list-item"][data-entry-id="${field.entry}"]`).click()
    const card = page.getByTestId(field.card)
    return { card, input: card.getByTestId(field.input) }
  }

  const savedText = (state: MockState) => (field.tab === 'locations' ? state.maps[0].label : state.photos[0].caption)

  test(`набранная подпись ${field.name} не сбрасывается, когда догружается миниатюра`, async ({ asMaster }) => {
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
    await expect.poll(() => savedText(state)).toBe('Новая подпись')
    await expect(input).toHaveValue('Новая подпись')
  })

  test(`подпись ${field.name}, которую правят во время сохранения, не сбрасывается`, async ({ asMaster }) => {
    const state = createMockState()
    state.photos = [{ ...PHOTO_1 }]
    state.photoPatchDelayMs = 400
    state.mapPatchDelayMs = 400
    await setupSceneEditorMocks(asMaster, state)

    const { card, input } = await openCaption(asMaster)
    await input.fill('Первая')
    await input.blur()
    await input.fill('Вторая')
    await expect.poll(() => savedText(state)).toBe('Первая')
    // The delete button names the stored caption: the saved row has reached the form
    await expect(card.getByTestId(`${field.card}-delete`)).toHaveAttribute('aria-label', /Первая/)
    await expect(input).toHaveValue('Вторая')

    // Spaces around the text are not kept, in the base or in the field
    await input.fill('  Вторая ')
    await input.blur()
    await expect(input).toHaveValue('Вторая')
    expect(savedText(state)).toBe('Вторая')
  })
}

test('пустая подпись карты возвращается к сохранённой', async ({ asMaster }) => {
  await setupSceneEditorMocks(asMaster, createMockState())
  await asMaster.goto('./#/scene-editor')
  await asMaster.getByTestId('scene-editor-tab-locations').click()
  await asMaster.locator('[data-testid="scene-editor-list-item"][data-entry-id="loc-2"]').click()
  const input = asMaster.getByTestId('scene-editor-map-label')
  await input.fill('')
  await input.blur()
  await expect(input).toHaveValue('Пирс')
  await expect(asMaster.getByTestId('scene-editor-map-upload-message')).toBeVisible()
})

test('карта загружается в хранилище и удаляется вместе с файлом', async ({ asMaster }) => {
  const state = createMockState()
  await setupSceneEditorMocks(asMaster, state)

  await asMaster.goto('./#/scene-editor')
  await asMaster.getByTestId('scene-editor-tab-locations').click()
  await asMaster.locator('[data-testid="scene-editor-list-item"][data-entry-id="loc-1"]').click()
  await asMaster.getByTestId('scene-editor-map-upload-input').setInputFiles({
    name: 'map.png',
    mimeType: 'image/png',
    buffer: Buffer.from(TINY_PNG_BASE64, 'base64'),
  })

  const map = asMaster.getByTestId('scene-editor-map')
  await expect(map).toHaveCount(1)
  expect(state.uploadedPaths).toHaveLength(1)
  expect(state.uploadedPaths[0]).toMatch(/^locations\/loc-1\/[0-9a-f-]+\.(webp|jpg)$/)
  expect(state.maps.find((item) => item.storage_path === state.uploadedPaths[0])?.label).toBe('Карта 1')

  await map.getByTestId('scene-editor-map-delete').click()
  await expect(map).toHaveCount(0)
  await expect.poll(() => state.removedPaths).toEqual(state.uploadedPaths)
})

test('если запись карты не создалась и файл не удалился, мастер видит обе ошибки', async ({ asMaster }) => {
  const state = createMockState()
  state.failNextMapInsert = true
  state.failStorageRemove = true
  await setupSceneEditorMocks(asMaster, state)

  await asMaster.goto('./#/scene-editor')
  await asMaster.getByTestId('scene-editor-tab-locations').click()
  await asMaster.locator('[data-testid="scene-editor-list-item"][data-entry-id="loc-1"]').click()
  await asMaster.getByTestId('scene-editor-map-upload-input').setInputFiles({
    name: 'map.png',
    mimeType: 'image/png',
    buffer: Buffer.from(TINY_PNG_BASE64, 'base64'),
  })

  const message = asMaster.getByTestId('scene-editor-map-upload-message')
  await expect(message).toHaveAttribute('data-status', 'error')
  await expect(message).toContainText('не удалось удалить из хранилища')
  await expect(asMaster.getByTestId('scene-editor-map')).toHaveCount(0)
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
