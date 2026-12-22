import { test, expect } from './fixtures.ts'
import type { Locator } from '@playwright/test'
import { join } from 'node:path'

// People may use the test project at the same time (any profile but Den), so the test checks its own two
// profiles and that the counter matches the slots, not an exact number.
async function expectCountMatchesSlots(players: Locator) {
  await expect(async () => {
    const online = await players.locator('[data-status="online"]').count()
    const total = await players.locator('[data-profile-id]').count()
    expect(await players.getByTestId('online-players-title').textContent()).toBe(`За столом · ${online} из ${total}`)
  }).toPass()
}

test('мастер и Дэн видят друг друга; после закрытия Дэн становится не в сети', async ({ asMaster, browser }) => {
  const denContext = await browser.newContext({ storageState: join(process.cwd(), '.auth/den.json') })
  const denPage = await denContext.newPage()
  const masterPlayers = asMaster.getByTestId('online-players')
  const denPlayers = denPage.getByTestId('online-players')

  try {
    await asMaster.goto('./#/table')
    await denPage.goto(asMaster.url())
    await expect(masterPlayers.locator('[data-profile-id="den"]')).toHaveAttribute('data-status', 'online')
    await expect(denPlayers.locator('[data-profile-id="master"]')).toHaveAttribute('data-status', 'online')
    await expectCountMatchesSlots(masterPlayers)

    const masterOrder = await masterPlayers
      .locator('[data-profile-id]')
      .evaluateAll((items) => items.map((item) => item.getAttribute('data-profile-id')))
    expect(masterOrder).toEqual(['master', 'kolya', 'kostya', 'vadim', 'den'])
  } finally {
    await denContext.close()
  }

  await expect(masterPlayers.locator('[data-profile-id="den"]')).toHaveAttribute('data-status', 'offline')
  await expectCountMatchesSlots(masterPlayers)
})
