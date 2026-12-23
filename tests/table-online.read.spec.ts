import { test, expect } from './fixtures.ts'
import type { Locator } from '@playwright/test'
import { join } from 'node:path'
import { PLAYER_ID, PROFILE_IDS } from './test-profiles.ts'

// People may use the test project at the same time (any profile but these two), so the test checks its own two
// profiles and that the counter matches the slots, not an exact number.
async function expectCountMatchesSlots(players: Locator) {
  await expect(async () => {
    const online = await players.locator('[data-status="online"]').count()
    const total = await players.locator('[data-profile-id]').count()
    expect(await players.getByTestId('online-players-title').textContent()).toBe(`За столом · ${online} из ${total}`)
  }).toPass()
}

test('мастер и игрок видят друг друга; после закрытия игрок становится не в сети', async ({ asMaster, browser }) => {
  const playerContext = await browser.newContext({ storageState: join(process.cwd(), '.auth/player.json') })
  const playerPage = await playerContext.newPage()
  const masterPlayers = asMaster.getByTestId('online-players')
  const playerPlayers = playerPage.getByTestId('online-players')

  try {
    await asMaster.goto('./#/table')
    await playerPage.goto(asMaster.url())
    await expect(masterPlayers.locator(`[data-profile-id="${PLAYER_ID}"]`)).toHaveAttribute('data-status', 'online')
    await expect(playerPlayers.locator('[data-profile-id="master"]')).toHaveAttribute('data-status', 'online')
    await expectCountMatchesSlots(masterPlayers)

    const masterOrder = await masterPlayers
      .locator('[data-profile-id]')
      .evaluateAll((items) => items.map((item) => item.getAttribute('data-profile-id')))
    expect(masterOrder).toEqual(PROFILE_IDS)
  } finally {
    await playerContext.close()
  }

  await expect(masterPlayers.locator(`[data-profile-id="${PLAYER_ID}"]`)).toHaveAttribute('data-status', 'offline')
  await expectCountMatchesSlots(masterPlayers)
})
