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
    created_at: string
  }[]
  npcs: {
    id: string
    name: string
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
  sceneInserts: number
  failNextSceneNotes: boolean
  failNextReload: boolean
  failDeleteActive: boolean
}

function createMockState(): MockState {
  const now = '2026-12-17T12:00:00.000Z'
  return {
    locations: [
      { id: 'loc-1', title: 'Старый парк', created_at: now },
      { id: 'loc-2', title: 'Заброшенный причал', created_at: now },
    ],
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
        title: 'Вход в парк',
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
    if (path === 'profiles' || path === 'table_state') {
      await route.continue()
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
      if (path === 'npcs') return json(state.npcs)
      if (path === 'npc_notes') return json(state.npcNotes)
      if (path === 'scenes') return json(state.scenes)
      if (path === 'scene_master_notes') return json(state.sceneNotes)
      if (path === 'scene_history_snapshots') return json([])
      if (path === 'scene_photos') return json([])
      if (path === 'scene_npcs') return json([])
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

    if (path === 'locations' && method === 'POST') {
      const body = request.postDataJSON() as { title: string }
      const created = { id: `loc-${Date.now()}`, title: body.title, created_at: new Date().toISOString() }
      state.locations.push(created)
      return json(created, 201)
    }

    if (path === 'npcs' && method === 'POST') {
      const body = request.postDataJSON() as Partial<MockState['npcs'][number]>
      const created = {
        id: `npc-${Date.now()}`,
        name: body.name ?? 'NPC',
        occupation: body.occupation ?? '',
        portrait_path: null,
        sleep: body.sleep ?? 10,
        hunger: body.hunger ?? 10,
        physical: body.physical ?? 10,
        mental: body.mental ?? 10,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }
      state.npcs.push(created)
      return json(created, 201)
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
}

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

test('характеристики NPC проверяются до отправки в базу (пусто, 0, 11, 2.5)', async ({ asMaster }) => {
  const state = createMockState()
  await setupSceneEditorMocks(asMaster, state)
  let npcPostCalls = 0
  asMaster.on('request', (req) => {
    if (req.url().includes('/rest/v1/npcs') && req.method() === 'POST') npcPostCalls += 1
  })

  await asMaster.goto('./#/scene-editor')
  await asMaster.getByTestId('scene-editor-tab-npcs').click()
  await asMaster.getByTestId('scene-editor-create-button').click()
  await asMaster.getByTestId('scene-editor-title-input').fill('Тестовый NPC')

  const sleepInput = asMaster.getByTestId('scene-editor-stat-sleep')
  const saveButton = asMaster.getByTestId('scene-editor-save-button')

  for (const invalidValue of ['0', '11', '2.5', '']) {
    await sleepInput.fill(invalidValue)
    await expect(sleepInput).toHaveAttribute('aria-invalid', 'true')
    await expect(asMaster.getByTestId('scene-editor-stats-error')).toBeVisible()
    await expect(saveButton).toBeDisabled()
  }

  expect(npcPostCalls).toBe(0)

  await sleepInput.fill('7')
  await expect(sleepInput).toHaveAttribute('aria-invalid', 'false')
  await expect(asMaster.getByTestId('scene-editor-stats-error')).toBeHidden()
  await expect(saveButton).toBeEnabled()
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

  await asMaster.getByTestId('scene-editor-save-button').click()
  await expect(asMaster.getByTestId('scene-editor-feedback')).toBeHidden()
  await expect(asMaster.getByTestId('scene-editor-save-state')).toContainText('Все изменения сохранены')
  expect(state.sceneInserts).toBe(1)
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
  asMaster.once('dialog', (dialog) => dialog.accept())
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

test('при смене локации стартовая карта остаётся невыбранной, а сводка на NPC и локациях не показывает сцену', async ({
  asMaster,
}) => {
  const state = createMockState()
  await setupSceneEditorMocks(asMaster, state)

  await asMaster.goto('./#/scene-editor')
  await asMaster.getByTestId('scene-editor-create-button').click()
  await asMaster.getByTestId('scene-editor-location-select').selectOption('loc-2')
  await expect(asMaster.getByTestId('scene-editor-map-select')).toHaveValue('')

  await asMaster.getByTestId('scene-editor-tab-npcs').click()
  await asMaster.getByTestId('scene-editor-confirm-discard').click()
  await asMaster.getByTestId('scene-editor-create-button').click()
  await expect(asMaster.getByTestId('scene-editor-summary-label')).toHaveText('РОД ЗАНЯТИЙ')
  await expect(asMaster.getByTestId('scene-editor-summary-value')).toHaveText('—')
  await expect(asMaster.getByTestId('scene-editor-summary-counts')).not.toContainText('карты')

  await asMaster.getByTestId('scene-editor-tab-locations').click()
  await asMaster.getByTestId('scene-editor-list-item').first().click()
  await expect(asMaster.getByTestId('scene-editor-summary-label')).toHaveText('СВЯЗИ')
  await expect(asMaster.getByTestId('scene-editor-summary-counts')).not.toContainText('фото')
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
  await asMaster.locator('a[href="#/scene-editor"]').click()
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
  await asMaster.locator('a[href="#/scene-editor"]').click()
  await asMaster.reload()
  await asMaster.getByTestId('scene-editor-create-button').click()
  await asMaster.getByTestId('scene-editor-notes-input').fill('Заметка без названия')

  await asMaster.goBack()
  await expect(asMaster.getByTestId('scene-editor-confirm-overlay')).toBeVisible()
  await expect(asMaster).toHaveURL(/#\/scene-editor$/)
  expect(beforeUnloadDialogs).toBe(0)
})
