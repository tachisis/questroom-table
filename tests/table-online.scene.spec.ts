import type { SupabaseClient } from '@supabase/supabase-js'
import type { Page, Route } from '@playwright/test'
import { clientFor, test, expect } from './fixtures.ts'
import type { Database } from '../src/lib/supabase/database.types.ts'
import { PLAYER_ID } from './test-profiles.ts'

// Scenarios of an active scene on the shared table: the master changes it, the player sees the result without reload.
// Each test starts its own e2e-* scene and restores the player's card, so the test project stays as it was.

type Client = SupabaseClient<Database>
const STATS = ['sleep', 'hunger', 'physical', 'mental'] as const

async function must<T>(query: PromiseLike<{ data: T; error: unknown }>): Promise<NonNullable<T>> {
  const { data, error } = await query
  if (error) throw error
  if (data === null || data === undefined) throw new Error('Supabase returned no data')
  return data
}

// For writes without a returned row
async function run(query: PromiseLike<{ error: unknown }>) {
  const { error } = await query
  if (error) throw error
}

interface Fixture {
  master: Client
  player: Client
  sceneId: string
  npcId: string
  photoId: string
}

// Each test sets up a whole scene and waits for Realtime on two pages
test.describe.configure({ timeout: 90_000 })

let fixture: Fixture | null = null
let cleanup: (() => Promise<void>)[] = []

// Every step runs even if an earlier one fails: a scene left active breaks the next runs
test.afterEach(async () => {
  const errors: unknown[] = []
  for (const step of cleanup.reverse()) {
    try {
      await step()
    } catch (error) {
      errors.push(error)
    }
  }
  cleanup = []
  fixture = null
  if (errors.length) throw new AggregateError(errors, 'e2e cleanup failed, remove e2e-* rows by hand')
})

// An active scene with one NPC on the table and one visible photo; the player's card and notes come back afterwards
async function startScene(asMaster: Page, asPlayer: Page): Promise<Fixture> {
  await Promise.all([asMaster.goto('./#/table'), asPlayer.goto('./#/table')])
  const master = await clientFor(asMaster)
  const player = await clientFor(asPlayer)
  const prefix = `e2e-${Date.now()}-`

  const card = await must(master.from('characters').select('*').eq('profile_id', PLAYER_ID).single())
  cleanup.push(async () => {
    await run(
      master
        .from('characters')
        .update({ sleep: card.sleep, hunger: card.hunger, physical: card.physical, mental: card.mental })
        .eq('profile_id', PLAYER_ID),
    )
  })
  const { data: notes, error: notesError } = await player
    .from('character_notes')
    .select('content')
    .eq('profile_id', PLAYER_ID)
    .maybeSingle()
  if (notesError) throw notesError
  cleanup.push(async () => {
    await run(player.from('character_notes').upsert({ profile_id: PLAYER_ID, content: notes?.content ?? '' }))
  })

  const location = await must(
    master
      .from('locations')
      .insert({ title: `${prefix}location` })
      .select('id')
      .single(),
  )
  cleanup.push(async () => {
    await run(master.from('locations').delete().eq('id', location.id))
  })
  const npc = await must(
    master
      .from('npcs')
      .insert({ name: `${prefix}npc`, occupation: 'e2e', sleep: 5 })
      .select('id')
      .single(),
  )
  cleanup.push(async () => {
    await run(master.from('npcs').delete().eq('id', npc.id))
  })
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
    if (data) await run(master.rpc('delete_scene', { p_scene_id: scene.id }))
  })
  await run(master.from('scene_npcs').insert({ scene_id: scene.id, npc_id: npc.id }))
  // No file behind the path: the strip shows a placeholder, which is enough for visibility checks
  const photo = await must(
    master
      .from('scene_photos')
      .insert({ scene_id: scene.id, storage_path: `scenes/${scene.id}/e2e.webp`, caption: `${prefix}photo` })
      .select('id')
      .single(),
  )
  await run(master.rpc('start_scene', { p_scene_id: scene.id }))

  await expect(asPlayer.getByTestId('table-screen')).toHaveAttribute('data-scene-state', 'active')
  await expect(asMaster.getByTestId('table-screen')).toHaveAttribute('data-scene-state', 'active')
  fixture = { master, player, sceneId: scene.id, npcId: npc.id, photoId: photo.id }
  return fixture
}

function stat(page: Page, name: (typeof STATS)[number]) {
  return page.getByTestId('character-pane').locator(`[data-testid="character-stat"][data-stat="${name}"]`)
}

async function openPanelTab(asMaster: Page, tab: 'scene' | 'stats' | 'notes') {
  const panel = asMaster.getByTestId('master-panel')
  if (!(await panel.isVisible())) await asMaster.getByTestId('master-panel-toggle').click()
  await asMaster.locator(`[data-testid="master-panel-tab"][data-tab="${tab}"]`).click()
  await expect(panel).toHaveAttribute('data-tab', tab)
}

test('«Завершить сцену» срабатывает со второго нажатия, сохраняет строку сцены и возвращает игрока к ожиданию', async ({
  asMaster,
  asPlayer,
}) => {
  const { master, sceneId } = await startScene(asMaster, asPlayer)
  const line = `e2e строка ${Date.now()}`

  await asMaster.getByTestId('scene-line-field').fill(line)
  const endButton = asMaster.getByTestId('end-scene-button')
  await endButton.click()
  await expect(endButton).toHaveAttribute('data-confirm', 'true')
  await expect(asPlayer.getByTestId('table-screen')).toHaveAttribute('data-scene-state', 'active')
  // The second press comes before the 500 ms autosave: the text must still reach the scene
  await endButton.click()

  await expect(asPlayer.getByTestId('table-screen')).toHaveAttribute('data-scene-state', 'waiting')
  await expect(asMaster.getByTestId('table-screen')).toHaveAttribute('data-scene-state', 'waiting')
  const scene = await must(master.from('scenes').select('status, scene_line_text').eq('id', sceneId).single())
  expect(scene).toEqual({ status: 'completed', scene_line_text: line })
})

test('строка сцены и NPC на столе доходят до игрока без перезагрузки', async ({ asMaster, asPlayer }) => {
  const { npcId } = await startScene(asMaster, asPlayer)
  const line = `e2e строка ${Date.now()}`

  await asMaster.getByTestId('scene-line-field').fill(line)
  await asMaster.getByTestId('scene-line-field').press('Enter')
  await expect(asPlayer.getByTestId('scene-line-text')).toHaveText(line)
  // A line that does not fit shows where it goes on
  const scroller = asPlayer.getByTestId('scene-line')
  await expect(scroller.getByTestId('scroll-right')).toHaveCount(0)
  await asMaster.getByTestId('scene-line-field').fill(`${line} `.repeat(12))
  await expect(asMaster.getByTestId('scene-line').getByTestId(/^scroll-/)).toHaveCount(1)
  await expect(scroller.getByTestId('scroll-left')).toHaveCount(0)
  await scroller.getByTestId('scroll-right').click()
  await expect(scroller.getByTestId('scroll-left')).toBeVisible()

  const npcOption = asPlayer.locator(`[data-testid="character-npc-select"] option[value="${npcId}"]`)
  await expect(npcOption).toHaveCount(0)
  await openPanelTab(asMaster, 'scene')
  await asMaster.locator(`[data-testid="master-panel-npc-remove"]`).first().click()
  await expect(asMaster.locator('[data-testid="master-panel-npc-remove"]')).toHaveCount(0)
  await asMaster.getByTestId('master-panel-npc-menu').click()
  await asMaster.locator(`[data-testid="master-panel-npc-option"][data-npc-id="${npcId}"]`).click()
  await expect(asMaster.locator('[data-testid="master-panel-npc-remove"]')).toHaveCount(1)
})

// Holds every matching write of the page until the test lets it through
async function holdWrites(page: Page, url: string) {
  const held: { method: string; route: Route }[] = []
  await page.route(url, async (route) => {
    const method = route.request().method()
    if (['DELETE', 'POST', 'PATCH'].includes(method)) held.push({ method, route })
    else await route.continue()
  })
  return { held, methods: () => held.map((item) => item.method) }
}

test('NPC, которого убрали и сразу вернули, остаётся на столе: вставка ждёт удаления', async ({
  asMaster,
  asPlayer,
}) => {
  const { master, sceneId, npcId } = await startScene(asMaster, asPlayer)
  const { held, methods } = await holdWrites(asMaster, '**/rest/v1/scene_npcs*')
  const onTable = asMaster.getByTestId('master-panel-npc-remove')

  await openPanelTab(asMaster, 'scene')
  await onTable.click()
  await expect(onTable).toHaveCount(0)
  await asMaster.getByTestId('master-panel-npc-menu').click()
  await asMaster.locator(`[data-testid="master-panel-npc-option"][data-npc-id="${npcId}"]`).click()
  await expect(onTable).toHaveCount(1)
  expect(methods()).toEqual(['DELETE'])

  await held[0].route.continue()
  await expect.poll(methods).toEqual(['DELETE', 'POST'])
  // The scene was re-read between the two writes, without the NPC, and the panel still shows the choice
  await expect(onTable).toHaveCount(1)

  const inserted = asMaster.waitForResponse((response) => response.request() === held[1].route.request())
  await held[1].route.continue()
  await inserted
  expect(await must(master.from('scene_npcs').select('npc_id').eq('scene_id', sceneId))).toEqual([{ npc_id: npcId }])
  await expect(onTable).toHaveCount(1)
})

test('последний клик по NPC сохраняется, даже если первый запрос не прошёл', async ({ asMaster, asPlayer }) => {
  const { master, sceneId, npcId } = await startScene(asMaster, asPlayer)
  const { held, methods } = await holdWrites(asMaster, '**/rest/v1/scene_npcs*')
  const onTable = asMaster.getByTestId('master-panel-npc-remove')

  await openPanelTab(asMaster, 'scene')
  await asMaster.getByTestId('master-panel-npc-menu').click()
  const option = asMaster.locator(`[data-testid="master-panel-npc-option"][data-npc-id="${npcId}"]`)
  for (const selected of ['false', 'true', 'false']) {
    await option.click()
    await expect(option).toHaveAttribute('aria-checked', selected)
  }

  await held[0].route.abort()
  // The middle click is outdated, only the last one is sent
  await expect.poll(methods).toEqual(['DELETE', 'DELETE'])
  const removed = asMaster.waitForResponse((response) => response.request() === held[1].route.request())
  await held[1].route.continue()
  await removed
  expect(await must(master.from('scene_npcs').select('npc_id').eq('scene_id', sceneId))).toEqual([])
  await expect(onTable).toHaveCount(0)
})

test('скрытое мастером фото пропадает у игрока, даже открытое', async ({ asMaster, asPlayer }) => {
  const { photoId } = await startScene(asMaster, asPlayer)
  const playerThumb = asPlayer.locator(`[data-testid="photo-thumb"][data-photo-id="${photoId}"]`)

  await expect(asPlayer.getByTestId('photo-viewer')).toHaveAttribute('data-photo-id', photoId)

  await openPanelTab(asMaster, 'scene')
  await asMaster.locator(`[data-photo-id="${photoId}"] [data-testid="master-panel-photo-visibility"]`).click()
  await expect(asMaster.locator(`[data-testid="photo-thumb"][data-photo-id="${photoId}"]`)).toHaveAttribute(
    'data-hidden',
    'true',
  )

  await expect(playerThumb).toHaveCount(0)
  await expect(asPlayer.getByTestId('photo-viewer')).toHaveCount(0)

  await asMaster.locator(`[data-photo-id="${photoId}"] [data-testid="master-panel-photo-visibility"]`).click()
  await expect(playerThumb).toBeVisible()

  // The eye on the thumbnail: one press, and the photo does not open for anyone
  const masterThumb = asMaster.locator(`[data-testid="photo-thumb"][data-photo-id="${photoId}"]`)
  const eye = asMaster.getByTestId('photo-thumb-visibility')
  await expect(asPlayer.getByTestId('photo-thumb-visibility')).toHaveCount(0)
  await asMaster.keyboard.press('Escape')
  await asPlayer.keyboard.press('Escape')

  await eye.click()
  await expect(masterThumb).toHaveAttribute('data-hidden', 'true')
  await expect(eye).toHaveAttribute('aria-pressed', 'false')
  await expect(playerThumb).toHaveCount(0)

  await eye.click()
  await expect(masterThumb).toHaveAttribute('data-hidden', 'false')
  await expect(playerThumb).toBeVisible()
  await expect(asMaster.getByTestId('photo-viewer')).toHaveCount(0)
  await expect(asPlayer.getByTestId('photo-viewer')).toHaveCount(0)
})

test('NPC на столе: игрок видит «Неизвестного», а имя — после того как мастер его открыл', async ({
  asMaster,
  asPlayer,
}) => {
  const { master, player, npcId, sceneId } = await startScene(asMaster, asPlayer)
  const { name } = await must(master.from('npcs').select('name').eq('id', npcId).single())
  const itemOf = (page: Page) => page.locator(`[data-testid="npc-strip-item"][data-npc-id="${npcId}"]`)

  await run(master.rpc('set_npc_ambush', { p_scene_id: sceneId, p_npc_id: npcId, p_ambush: true }))
  const leave = itemOf(asMaster).getByTestId('npc-strip-leave-ambush')
  await expect(leave).toBeVisible()
  await expect(itemOf(asPlayer)).toHaveCount(0)
  await leave.click()
  await expect(leave).toHaveCount(0)
  await expect(itemOf(asPlayer).getByTestId('npc-strip-name')).toHaveText('Неизвестный')
  await expect(itemOf(asPlayer)).toHaveAttribute('data-revealed', 'false')
  await expect(itemOf(asPlayer).getByTestId('npc-strip-name')).not.toContainText(name)
  await expect(asPlayer.getByTestId('npc-strip-reveal')).toHaveCount(0)
  await expect(itemOf(asMaster).getByTestId('npc-strip-name')).toHaveText(name)
  // Neither the table nor the functions give the name away
  expect(await must(player.from('npcs').select('id'))).toEqual([])
  expect(JSON.stringify(await must(player.rpc('list_scene_npcs')))).not.toContain(name)
  expect(JSON.stringify(await must(player.rpc('list_character_dossiers')))).not.toContain(npcId)

  await itemOf(asMaster).getByTestId('npc-strip-reveal').click()
  await expect(itemOf(asPlayer)).toHaveAttribute('data-revealed', 'true')
  await expect(itemOf(asPlayer).getByTestId('npc-strip-name')).toHaveText(name)
  // A new name comes without a reload too
  await run(
    master
      .from('npcs')
      .update({ name: `${name}-2` })
      .eq('id', npcId),
  )
  await expect(itemOf(asPlayer).getByTestId('npc-strip-name')).toHaveText(`${name}-2`)

  await itemOf(asMaster).getByTestId('npc-strip-reveal').click()
  await expect(itemOf(asPlayer)).toHaveAttribute('data-revealed', 'false')
  await run(master.from('scene_npcs').delete().eq('npc_id', npcId))
  await expect(itemOf(asPlayer)).toHaveCount(0)
})

test('NPC, которого открыли и сразу скрыли, остаётся скрытым: второй запрос ждёт первого', async ({
  asMaster,
  asPlayer,
}) => {
  const { master, npcId } = await startScene(asMaster, asPlayer)
  const { held, methods } = await holdWrites(asMaster, '**/rest/v1/npcs*')
  const item = asMaster.locator(`[data-testid="npc-strip-item"][data-npc-id="${npcId}"]`)
  const reveal = item.getByTestId('npc-strip-reveal')

  await reveal.click()
  await expect(item).toHaveAttribute('data-revealed', 'true')
  await reveal.click()
  await expect(item).toHaveAttribute('data-revealed', 'false')
  expect(methods()).toEqual(['PATCH'])

  await held[0].route.continue()
  await expect.poll(methods).toEqual(['PATCH', 'PATCH'])
  // The NPCs were re-read between the two writes, and the table still shows the last choice
  await expect(item).toHaveAttribute('data-revealed', 'false')
  const hidden = asMaster.waitForResponse((response) => response.request() === held[1].route.request())
  await held[1].route.continue()
  await hidden
  expect(await must(master.from('npcs').select('revealed').eq('id', npcId).single())).toEqual({ revealed: false })
  await expect(item).toHaveAttribute('data-revealed', 'false')
})

test('полоска «Нет связи» стоит под шапкой и ничего не сдвигает ни на столе, ни в других разделах', async ({
  asMaster,
  asPlayer,
}) => {
  await startScene(asMaster, asPlayer)
  for (const page of [asMaster, asPlayer]) {
    await page.setViewportSize({ width: 1280, height: 720 })
    const places = async () => [
      await page.getByTestId('character-card').boundingBox(),
      await page.locator('.table-stage').boundingBox(),
      await page.getByTestId('rules-button').boundingBox(),
    ]
    const before = await places()
    await page.context().setOffline(true)
    const strip = page.getByTestId('connection-strip')
    await expect(strip).toBeVisible()
    expect(await places()).toEqual(before)
    const notice = (await strip.boundingBox())!
    expect(notice.y + notice.height).toBeLessThanOrEqual(before[0]!.y)
    expect(notice.y + notice.height).toBeLessThanOrEqual(before[2]!.y)
    await page.context().setOffline(false)
    await expect(strip).toHaveCount(0, { timeout: 20_000 })
  }

  await asPlayer.evaluate(() => (location.hash = '#/characters'))
  const card = asPlayer.getByTestId('character-card').first()
  await expect(card).toBeVisible()
  const place = await card.boundingBox()
  await asPlayer.context().setOffline(true)
  const strip = asPlayer.getByTestId('connection-strip')
  await expect(strip).toBeVisible({ timeout: 20_000 })
  expect(await card.boundingBox()).toEqual(place)

  // What does not fit is cut, the whole text is in the tooltip
  await strip.hover()
  await expect(strip).not.toHaveAttribute('title')
  await strip.evaluate((element) => (element.style.width = '300px'))
  await asPlayer.mouse.move(0, 300)
  await strip.hover({ position: { x: 100, y: 10 } })
  await expect(strip).toHaveAttribute('title', /связь вернётся/)
})

test('клик, до которого не дошла очередь из-за обрыва связи, не остаётся на экране', async ({ asMaster, asPlayer }) => {
  const { master, npcId } = await startScene(asMaster, asPlayer)
  const { held } = await holdWrites(asMaster, '**/rest/v1/npcs*')
  const item = asMaster.locator(`[data-testid="npc-strip-item"][data-npc-id="${npcId}"]`)
  const reveal = item.getByTestId('npc-strip-reveal')
  for (const revealed of ['true', 'false', 'true']) {
    await reveal.click()
    await expect(item).toHaveAttribute('data-revealed', revealed)
  }

  await asMaster.context().setOffline(true)
  await expect(asMaster.getByTestId('connection-strip')).toBeVisible()
  await held[0].route.abort()
  // The waiting click gets its turn while there is still no connection
  await expect(asMaster.getByTestId('table-error')).toContainText('Это можно будет сделать', { timeout: 20_000 })
  await asMaster.context().setOffline(false)
  await expect(asMaster.getByTestId('connection-strip')).toHaveCount(0, { timeout: 20_000 })
  await expect(item).toHaveAttribute('data-revealed', 'false')
  expect(await must(master.from('npcs').select('revealed').eq('id', npcId).single())).toEqual({ revealed: false })
})

test('«Показать всем» открывает фото у игрока, даже скрытое, а «Убрать у всех» закрывает', async ({
  asMaster,
  asPlayer,
}) => {
  const { master, photoId } = await startScene(asMaster, asPlayer)
  await run(master.from('scene_photos').update({ hidden: true }).eq('id', photoId))
  const playerThumb = asPlayer.locator(`[data-testid="photo-thumb"][data-photo-id="${photoId}"]`)
  const viewer = asPlayer.getByTestId('photo-viewer')
  await expect(playerThumb).toHaveCount(0)

  await expect(asMaster.getByTestId('photo-viewer')).toHaveAttribute('data-photo-id', photoId)
  const show = asMaster.getByTestId('photo-show-everyone')
  await show.click()
  await expect(viewer).toBeVisible()
  await expect(asPlayer.getByTestId('photo-show-everyone')).toHaveCount(0)
  await expect(show).toHaveAttribute('data-shown', 'true')

  // The player may close the photo; a table opened during the showing joins it
  await asPlayer.keyboard.press('Escape')
  await expect(viewer).toHaveCount(0)
  // Closed means closed: coming back from another section does not open it again
  await asPlayer.getByTestId('header-characters-link').click()
  await expect(asPlayer.getByTestId('table-screen')).toHaveCount(0)
  await asPlayer.getByTestId('header-table-link').click()
  await expect(playerThumb).toBeVisible()
  await expect(viewer).toHaveCount(0)
  await asPlayer.reload()
  await expect(viewer).toBeVisible()

  await show.click()
  await expect(viewer).toHaveCount(0)
  await expect(playerThumb).toBeVisible()
})

test('игрок видит, насколько изменился показатель и почему', async ({ asMaster, asPlayer }) => {
  // The clock of the player's device is 11 minutes fast: the changes must arrive anyway
  await asPlayer.addInitScript(() => {
    const now = Date.now
    Date.now = () => now() + 11 * 60_000
  })
  const { master } = await startScene(asMaster, asPlayer)
  await run(master.from('characters').update({ mental: 8, sleep: 5 }).eq('profile_id', PLAYER_ID))
  await expect(stat(asPlayer, 'mental')).toHaveAttribute('data-value', '8')
  await asMaster.locator(`[data-testid="character-tab"][data-profile-id="${PLAYER_ID}"]`).click()
  await expect(stat(asMaster, 'mental')).toHaveAttribute('data-value', '8')
  // The series of the setup is over: a change more than 15 s later starts a new one
  await asPlayer.waitForTimeout(16_000)

  const reason = `e2e причина ${Date.now()}`
  await asMaster.getByTestId('character-stat-reason').fill(reason)
  const minus = stat(asMaster, 'mental').locator('[data-testid="character-stat-step"][data-delta="-1"]')
  await minus.click()
  await expect(stat(asPlayer, 'mental')).toHaveAttribute('data-change', '-1')
  // The second change starts the fade over
  await asPlayer.waitForTimeout(2500)
  const fadeTime = () => stat(asPlayer, 'mental').evaluate((row) => Number(row.getAnimations()[0]?.currentTime))
  expect(await fadeTime()).toBeGreaterThan(2000)
  await minus.click()
  await expect(stat(asPlayer, 'mental')).toHaveAttribute('data-change', '-2')
  expect(await fadeTime()).toBeLessThan(2000)
  const change = asPlayer.locator('[data-testid="character-stat-change"][data-stat="mental"]')
  await expect(change).toContainText(reason)
  // The words of the master stand right above the row
  const tooltip = asPlayer.locator('[data-testid="stat-reason"][data-stat="mental"]')
  await expect(tooltip).toContainText(reason)
  const tooltipBox = (await tooltip.boundingBox())!
  expect(tooltipBox.y + tooltipBox.height).toBeLessThanOrEqual((await stat(asPlayer, 'mental').boundingBox())!.y)
  // The highlight fades, the difference and the reason stay, and the reason does not stick to the next change
  await expect(stat(asPlayer, 'mental')).not.toHaveAttribute('data-change')
  await expect(stat(asPlayer, 'mental')).toHaveAttribute('data-delta', '-2')
  await expect(change).toContainText(reason)
  await tooltip.getByTestId('stat-reason-close').click()
  await expect(tooltip).toHaveCount(0)
  await expect(stat(asPlayer, 'mental')).toHaveAttribute('data-delta', '-2')
  await expect(asMaster.getByTestId('character-stat-reason')).toHaveValue('', { timeout: 15_000 })
})

test('показатели: игрок видит только свою карточку, мастер меняет точками, «±» и массово из панели', async ({
  asMaster,
  asPlayer,
}) => {
  await startScene(asMaster, asPlayer)

  // The player: only their own card, read-only stats
  await expect(asPlayer.getByTestId('character-tab')).toHaveCount(0)
  await expect(asPlayer.getByTestId('character-npc-select')).toHaveCount(0)
  await expect(asPlayer.getByTestId('character-card')).toHaveAttribute('data-profile-id', PLAYER_ID)
  await expect(asPlayer.getByTestId('stat-dot')).toHaveCount(0)
  await expect(asPlayer.getByTestId('character-stat-step')).toHaveCount(0)

  await asMaster.locator(`[data-testid="character-tab"][data-profile-id="${PLAYER_ID}"]`).click()
  await expect(asMaster.getByTestId('character-card')).toHaveAttribute('data-profile-id', PLAYER_ID)

  await stat(asMaster, 'sleep').locator('[data-testid="stat-dot"][data-dot="3"]').click()
  await expect(stat(asPlayer, 'sleep')).toHaveAttribute('data-value', '3')
  await stat(asMaster, 'sleep').locator('[data-testid="character-stat-step"][data-delta="1"]').click()
  await expect(stat(asPlayer, 'sleep')).toHaveAttribute('data-value', '4')

  // Bounds: + is unavailable at 10, − at 1
  // A click on the dot of the current value lowers it by one, so 10 is reached from 9 with +
  await stat(asMaster, 'physical').locator('[data-testid="stat-dot"][data-dot="9"]').click()
  await expect(stat(asMaster, 'physical')).toHaveAttribute('data-value', '9')
  await stat(asMaster, 'physical').locator('[data-testid="character-stat-step"][data-delta="1"]').click()
  await expect(stat(asMaster, 'physical').locator('[data-testid="character-stat-step"][data-delta="1"]')).toBeDisabled()
  await stat(asMaster, 'mental').locator('[data-testid="stat-dot"][data-dot="1"]').click()
  await expect(stat(asMaster, 'mental').locator('[data-testid="character-stat-step"][data-delta="-1"]')).toBeDisabled()
  await expect(stat(asPlayer, 'physical')).toHaveAttribute('data-value', '10')
  await expect(stat(asPlayer, 'mental')).toHaveAttribute('data-value', '1')

  // Mass +1 for the player only
  await stat(asMaster, 'hunger').locator('[data-testid="stat-dot"][data-dot="5"]').click()
  await expect(stat(asPlayer, 'hunger')).toHaveAttribute('data-value', '5')
  await openPanelTab(asMaster, 'stats')
  await asMaster.locator('[data-testid="master-panel-recipient"][data-profile-id="all"]').click()
  await asMaster.locator(`[data-testid="master-panel-recipient"][data-profile-id="${PLAYER_ID}"]`).click()
  await expect(asMaster.locator('[data-testid="master-panel-recipient"][data-selected="true"]')).toHaveCount(1)
  await asMaster.locator('[data-testid="master-panel-stat-step"][data-stat="hunger"][data-delta="1"]').click()
  await expect(stat(asPlayer, 'hunger')).toHaveAttribute('data-value', '6')
})

test('последний клик по показателю сохраняется, даже если первый запрос не прошёл', async ({ asMaster, asPlayer }) => {
  const { master } = await startScene(asMaster, asPlayer)
  await run(master.from('characters').update({ sleep: 8 }).eq('profile_id', PLAYER_ID))
  await asMaster.locator(`[data-testid="character-tab"][data-profile-id="${PLAYER_ID}"]`).click()
  const sleep = stat(asMaster, 'sleep')
  await expect(sleep).toHaveAttribute('data-value', '8')

  const { held, methods } = await holdWrites(asMaster, '**/rest/v1/rpc/set_player_stat')
  for (const value of ['3', '6', '3']) {
    await sleep.locator(`[data-testid="stat-dot"][data-dot="${value}"]`).click()
    await expect(sleep).toHaveAttribute('data-value', value)
  }
  expect(methods()).toEqual(['POST'])

  await held[0].route.abort()
  // The middle click is outdated, only the last one is sent
  await expect.poll(methods).toEqual(['POST', 'POST'])
  await expect(sleep).toHaveAttribute('data-value', '3')
  await held[1].route.continue()
  await expect(stat(asPlayer, 'sleep')).toHaveAttribute('data-value', '3')
  await expect(sleep).toHaveAttribute('data-value', '3')
})

test('показатель, изменённый после возврата на стол, ждёт прежнего незаконченного запроса', async ({
  asMaster,
  asPlayer,
}) => {
  const { master } = await startScene(asMaster, asPlayer)
  await run(master.from('characters').update({ sleep: 8 }).eq('profile_id', PLAYER_ID))
  const playerTab = asMaster.locator(`[data-testid="character-tab"][data-profile-id="${PLAYER_ID}"]`)
  const sleep = stat(asMaster, 'sleep')
  await playerTab.click()
  await expect(sleep).toHaveAttribute('data-value', '8')

  const { held, methods } = await holdWrites(asMaster, '**/rest/v1/rpc/set_player_stat')
  await sleep.locator('[data-testid="stat-dot"][data-dot="3"]').click()
  await expect.poll(methods).toEqual(['POST'])
  await asMaster.getByTestId('header-characters-link').click()
  await expect(asMaster.getByTestId('table-screen')).toHaveCount(0)
  await asMaster.getByTestId('header-table-link').click()
  await playerTab.click()
  await expect(sleep).toHaveAttribute('data-value', '8')

  await sleep.locator('[data-testid="stat-dot"][data-dot="6"]').click()
  await expect(sleep).toHaveAttribute('data-value', '6')
  expect(methods()).toEqual(['POST'])
  await held[0].route.continue()
  await expect.poll(methods).toEqual(['POST', 'POST'])
  await held[1].route.continue()
  await expect(stat(asPlayer, 'sleep')).toHaveAttribute('data-value', '6')
  await expect(sleep).toHaveAttribute('data-value', '6')
})

test('«+» сразу после клика по точке считает от нового значения, пока карточка перечитывается', async ({
  asMaster,
  asPlayer,
}) => {
  const { master } = await startScene(asMaster, asPlayer)
  await run(master.from('characters').update({ sleep: 8, hunger: 5 }).eq('profile_id', PLAYER_ID))
  await asMaster.locator(`[data-testid="character-tab"][data-profile-id="${PLAYER_ID}"]`).click()
  const sleep = stat(asMaster, 'sleep')
  await expect(sleep).toHaveAttribute('data-value', '8')
  await expect(stat(asMaster, 'hunger')).toHaveAttribute('data-value', '5')

  const reads: Route[] = []
  let holding = true
  await asMaster.route('**/rest/v1/characters*', async (route) => {
    if (holding && route.request().method() === 'GET') reads.push(route)
    else await route.continue()
  })
  const saved = asMaster.waitForResponse((response) => response.url().endsWith('/rpc/set_player_stat'))
  await sleep.locator('[data-testid="stat-dot"][data-dot="3"]').click()
  await saved
  // The re-read after the write and the one from its own Realtime event, then one more that supersedes both
  await expect.poll(() => reads.length).toBeGreaterThanOrEqual(2)
  await run(master.from('characters').update({ hunger: 6 }).eq('profile_id', PLAYER_ID))
  await expect.poll(() => reads.length).toBeGreaterThanOrEqual(3)
  for (const route of reads.slice(0, -1)) {
    const answered = asMaster.waitForResponse((response) => response.request() === route.request())
    await route.continue()
    await (await answered).finished()
  }

  // The newest read is still on its way
  await sleep.locator('[data-testid="character-stat-step"][data-delta="1"]').click()
  await expect(sleep).toHaveAttribute('data-value', '4')
  holding = false
  await reads[reads.length - 1].continue()
  await expect(stat(asPlayer, 'sleep')).toHaveAttribute('data-value', '4')
  await expect(sleep).toHaveAttribute('data-value', '4')
})

test('заметки: игрок пишет свои, мастер читает их без правки и пишет заметки NPC', async ({ asMaster, asPlayer }) => {
  const { npcId } = await startScene(asMaster, asPlayer)
  const text = `e2e заметка ${Date.now()}`

  const playerNotes = asPlayer.getByTestId('character-notes')
  await expect(playerNotes).toHaveAttribute('data-editable', 'true')
  await expect(playerNotes).not.toHaveAttribute('readonly')
  const savedMark = asPlayer.getByTestId('saved-mark')
  await expect(savedMark).toHaveAttribute('data-visible', 'false')
  await playerNotes.fill(text)
  await expect(savedMark).toHaveAttribute('data-visible', 'true')
  await expect(savedMark).toHaveAttribute('data-visible', 'false')

  await asMaster.locator(`[data-testid="character-tab"][data-profile-id="${PLAYER_ID}"]`).click()
  const masterNotes = asMaster.getByTestId('character-notes')
  await expect(masterNotes).toHaveAttribute('data-editable', 'false')
  await expect(masterNotes).toHaveText(text)

  await asMaster.getByTestId('character-npc-select').selectOption(npcId)
  await expect(asMaster.getByTestId('character-card')).toHaveAttribute('data-kind', 'npc')
  await expect(masterNotes).toHaveAttribute('data-editable', 'true')
  await masterNotes.fill(`${text} npc`)
  await masterNotes.blur()
  await expect
    .poll(async () => (await must(fixture!.master.from('npc_notes').select('content').eq('npc_id', npcId))).length)
    .toBe(1)
  await expect(asMaster.getByTestId('saved-mark')).toHaveAttribute('data-visible', 'true')
  // Of another person: nothing has been saved there
  await asMaster.locator(`[data-testid="character-tab"][data-profile-id="${PLAYER_ID}"]`).click()
  await expect(asMaster.getByTestId('saved-mark')).toHaveCount(0)

  await openPanelTab(asMaster, 'notes')
  await asMaster.getByTestId('master-panel-scene-notes').fill(text)
  await expect(asMaster.getByTestId('saved-mark')).toHaveAttribute('data-visible', 'true')
})

test('права в базе: игрок не пишет чужой бросок, не меняет показатели и не читает заметки мастера', async ({
  asMaster,
  asPlayer,
}) => {
  const { master, player, sceneId, npcId } = await startScene(asMaster, asPlayer)
  await run(master.from('npc_notes').upsert({ npc_id: npcId, content: 'e2e секрет NPC' }))
  await run(master.from('scene_master_notes').upsert({ scene_id: sceneId, content: 'e2e секрет сцены' }))

  const foreignRoll = await player.from('rolls').insert({ profile_id: 'master', value: 20 })
  expect(foreignRoll.error).not.toBeNull()
  // Not their own either: only record_roll knows who may see it
  const ownRoll = await player.from('rolls').insert({ profile_id: PLAYER_ID, value: 20 })
  expect(ownRoll.error).not.toBeNull()
  const npcStat = await player.rpc('set_npc_stat', { p_npc_id: npcId, p_stat: 'sleep', p_value: 1 })
  expect(npcStat.error).not.toBeNull()
  const message = await player.from('phone_messages').insert({ recipient_profile_id: PLAYER_ID, body: 'e2e' })
  expect(message.error).not.toBeNull()

  const before = await must(player.from('characters').select('sleep').eq('profile_id', PLAYER_ID).single())
  await player.rpc('adjust_player_stat', {
    p_profile_ids: [PLAYER_ID],
    p_stat: 'sleep',
    p_delta: before.sleep > 1 ? -1 : 1,
  })
  const after = await must(player.from('characters').select('sleep').eq('profile_id', PLAYER_ID).single())
  expect(after.sleep).toBe(before.sleep)

  expect(await must(player.from('npc_notes').select('content'))).toEqual([])
  expect(await must(player.from('scene_master_notes').select('content'))).toEqual([])
})

test('число NPC готовой сцены обновляется у мастера на экране ожидания', async ({ asMaster }) => {
  await asMaster.goto('./#/table')
  await expect(asMaster.getByTestId('table-screen')).toHaveAttribute('data-scene-state', 'waiting')
  const master = await clientFor(asMaster)
  const title = `e2e-${Date.now()}`
  const location = await must(master.from('locations').insert({ title }).select('id').single())
  cleanup.push(async () => run(master.from('locations').delete().eq('id', location.id)))
  const npc = await must(master.from('npcs').insert({ name: title, occupation: 'e2e' }).select('id').single())
  cleanup.push(async () => run(master.from('npcs').delete().eq('id', npc.id)))
  const scene = await must(master.from('scenes').insert({ location_id: location.id, title }).select('id').single())
  cleanup.push(async () => run(master.rpc('delete_scene', { p_scene_id: scene.id })))

  const item = asMaster.locator(`[data-testid="ready-scene"][data-scene-id="${scene.id}"]`)
  await expect(item).toHaveAttribute('data-npc-count', '0')
  // The re-reads after the insert of the scene are over: only a new signal can bring the number
  await asMaster.waitForTimeout(1000)
  await run(master.from('scene_npcs').insert({ scene_id: scene.id, npc_id: npc.id }))
  await expect(item).toHaveAttribute('data-npc-count', '1')
})
