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
