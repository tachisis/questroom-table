import { clientFor, test, expect } from './fixtures.ts'
import { PLAYER_ID } from './test-profiles.ts'

// Stats and rolls of the smartphone view are the shared ones, so the test runs in the `write` project.
// Needs the migrations of docs/rolls.md and docs/game-table.md on the test project.

test('смартфон игрока: запрос мастера, бросок в общем журнале, изменение показателя', async ({
  asMaster,
  asPlayer,
}) => {
  for (const page of [asMaster, asPlayer]) await page.emulateMedia({ reducedMotion: 'reduce' })
  await asPlayer.setViewportSize({ width: 390, height: 844 })
  await Promise.all([asMaster.goto('./#/table'), asPlayer.goto('./#/table')])
  await expect(asMaster.getByTestId('roll-log')).toHaveAttribute('data-loaded', 'true')
  await expect(asPlayer.getByTestId('roll-log')).toHaveAttribute('data-loaded', 'true')

  const master = await clientFor(asMaster)
  const read = () => master.from('characters').select('sleep').eq('profile_id', PLAYER_ID).single()
  const before = (await read()).data!.sleep
  const changed = before > 1 ? before - 1 : before + 1
  const setSleep = (value: number, reason?: string) =>
    master.rpc('set_player_stat', { p_profile_id: PLAYER_ID, p_stat: 'sleep', p_value: value, p_reason: reason })

  try {
    const asked = await master.rpc('request_rolls', { p_profile_ids: [PLAYER_ID], p_label: 'прыжок через забор' })
    expect(asked.error).toBeNull()
    await expect(asPlayer.getByTestId('compact-roll-request')).toBeVisible()
    await expect(asPlayer.getByTestId('compact-tab-roll-count')).toHaveText('1')
    await asPlayer.getByTestId('compact-roll-request-open').click()
    await expect(asPlayer.getByTestId('compact-player')).toHaveAttribute('data-tab', 'roll')
    await expect(asPlayer.getByTestId('compact-roll-request')).toHaveCount(0)

    await asPlayer.getByTestId('roll-button').click()
    await expect(asPlayer.getByTestId('roll-request')).toHaveCount(0)
    const own = asPlayer.getByTestId('roll-log').locator('li').first()
    await expect(own.getByTestId('roll-log-label')).toHaveText('прыжок через забор')
    const top = asMaster.getByTestId('roll-log').locator('li').first()
    await expect(top).toHaveAttribute('data-roll-id', (await own.getAttribute('data-roll-id'))!)
    await expect(top).toHaveAttribute('data-profile-id', PLAYER_ID)

    expect((await setSleep(changed, 'не спит вторую ночь')).error).toBeNull()
    const statsTab = asPlayer.getByTestId('compact-tab-stats')
    await expect(asPlayer.getByTestId('compact-tab-stats-count')).toBeVisible()
    await statsTab.click()
    await expect(asPlayer.locator('[data-testid="character-stat"][data-stat="sleep"]')).toHaveAttribute(
      'data-value',
      String(changed),
    )
    await expect(asPlayer.locator('[data-testid="character-stat-change"][data-stat="sleep"]')).toContainText(
      'не спит вторую ночь',
    )
    await expect(asPlayer.getByTestId('compact-tab-stats-count')).toHaveCount(0)
  } finally {
    await setSleep(before)
    await master.from('roll_requests').delete().eq('profile_id', PLAYER_ID)
  }
})

test('смартфон игрока: открытая мастером локация, статья и правило читаются в «Материалах»', async ({
  asMaster,
  asPlayer,
}) => {
  await asPlayer.setViewportSize({ width: 390, height: 844 })
  await Promise.all([asMaster.goto('./#/materials'), asPlayer.goto('./#/materials')])
  await expect(asMaster.getByTestId('materials-screen')).toBeVisible()
  const master = await clientFor(asMaster)
  const title = `e2e-${Date.now()}-compact`
  const location = await master.rpc('save_location', {
    p_id: null,
    p_title: title,
    p_description: 'Описание локации',
    p_notes: 'Секрет мастера',
  })
  expect(location.error).toBeNull()
  const card = asPlayer.getByTestId('materials-card').filter({ hasText: title })
  const rulesTitle = `${title} правило`

  try {
    expect(
      (await master.from('location_materials').update({ is_open_to_players: true }).eq('location_id', location.data!))
        .error,
    ).toBeNull()
    await card.click()
    await expect(asPlayer.getByTestId('materials-view')).toContainText('Описание локации')
    await expect(asPlayer.getByTestId('materials-view')).not.toContainText('Секрет мастера')
    // What is open stands alone, «Back» returns to the cards
    await expect(asPlayer.getByTestId('materials-list')).toBeHidden()
    await expect(asPlayer.getByTestId('compact-tab-more')).toHaveCount(0)
    await asPlayer.goBack()
    await expect(asPlayer.getByTestId('materials-view')).toHaveCount(0)
    await expect(card).toBeVisible()

    const rule = { title: rulesTitle, body: 'Текст правила' }
    expect((await master.from('rule_sections').insert(rule)).error).toBeNull()
    await asPlayer.getByTestId('materials-tab-rules').click()
    await asPlayer.getByTestId('rules-contents-item').filter({ hasText: rulesTitle }).click()
    await expect(asPlayer.getByTestId('rules-section').filter({ hasText: rulesTitle })).toContainText('Текст правила')
    expect(await asPlayer.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  } finally {
    await master.from('locations').delete().eq('id', location.data!)
    await master.from('rule_sections').delete().eq('title', rulesTitle)
  }
})

test('смартфон мастера: пишет игроку, читает записи и открывает их со второго нажатия, правки нет', async ({
  asMaster,
  asPlayer,
}) => {
  await asMaster.setViewportSize({ width: 390, height: 844 })
  await asPlayer.setViewportSize({ width: 390, height: 844 })
  await Promise.all([asMaster.goto('./#/table'), asPlayer.goto('./#/table')])
  await expect(asMaster.getByTestId('compact-master')).toBeVisible()
  await expect(asPlayer.getByTestId('compact-player')).toBeVisible()
  const master = await clientFor(asMaster)
  const text = `e2e-${Date.now()}-compact`
  let locationId = ''

  try {
    // A new message takes the whole screen, «Back» leaves it
    await asMaster.getByTestId('compact-phone-compose').click()
    await expect(asMaster.getByTestId('compact-tab-more')).toHaveCount(0)
    await asMaster.goBack()
    await expect(asMaster.getByTestId('phone-compose')).toHaveCount(0)
    await asMaster.getByTestId('compact-phone-compose').click()
    await asMaster.getByTestId('phone-compose-to').selectOption(PLAYER_ID)
    await asMaster.getByTestId('phone-compose-text').fill(text)
    await asMaster.getByTestId('phone-compose-send').click()
    await expect(asMaster.getByTestId('phone-feed')).toContainText(text)
    await expect(asPlayer.getByTestId('compact-tab-messages-count')).toBeVisible()
    await asMaster.getByTestId('phone-back').click()

    const location = await master.rpc('save_location', {
      p_id: null,
      p_title: text,
      p_description: 'Описание локации',
      p_notes: 'Секрет мастера',
    })
    expect(location.error).toBeNull()
    locationId = location.data!
    const isOpen = async () =>
      (await master.from('location_materials').select('is_open_to_players').eq('location_id', locationId).single())
        .data!.is_open_to_players

    await asMaster.getByTestId('compact-tab-materials').click()
    await expect(asMaster.getByTestId('materials-screen')).toBeVisible()
    await expect(asMaster.getByTestId('materials-add')).toHaveCount(0)
    await asMaster.getByTestId('materials-card').filter({ hasText: text }).click()
    await expect(asMaster.getByTestId('materials-view')).toContainText('Секрет мастера')
    await expect(asMaster.getByTestId('materials-edit')).toHaveCount(0)
    await expect(asMaster.getByTestId('materials-delete')).toHaveCount(0)

    const access = asMaster.getByTestId('materials-access')
    // A double tap only asks
    await access.dblclick()
    await expect(access).toHaveAttribute('data-confirm', 'true')
    await asMaster.waitForTimeout(700)
    expect(await isOpen()).toBe(false)
    await access.click()
    await expect(access).toHaveAttribute('data-lit', 'true')
    await expect.poll(isOpen).toBe(true)
    await access.click()
    await expect(access).toHaveAttribute('data-lit', 'false')
    await expect.poll(isOpen).toBe(false)
    expect(await asMaster.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)

    await asMaster.goBack()
    await expect(asMaster.getByTestId('materials-view')).toHaveCount(0)
    await asMaster.getByTestId('compact-tab-characters').click()
    await expect(asMaster.getByTestId('character-card').first()).toBeVisible()
    await expect(asMaster.getByTestId('character-add')).toHaveCount(0)
    await asMaster.getByTestId('character-card').first().click()
    await expect(asMaster.getByTestId('character-dossier')).toBeVisible()
    await expect(asMaster.getByTestId('character-edit')).toHaveCount(0)
  } finally {
    if (locationId) await master.from('locations').delete().eq('id', locationId)
    const sent = await master.from('phone_messages').select('id').eq('body', text)
    for (const { id } of sent.data ?? []) await master.rpc('delete_phone_message', { p_id: id })
  }
})
