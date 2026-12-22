import type { Page } from '@playwright/test'
import { test, expect } from './fixtures.ts'
import { PLAYER_ID } from './test-profiles.ts'

// Rolls are shared by everyone at the table, so the test runs in the `write` project, one at a time.
// Needs migration 20261220000100_game_table.sql on the test project.

function topRoll(page: Page) {
  return page.getByTestId('roll-log').locator('li').first()
}

test('бросок игрока появляется в журнале у мастера без перезагрузки', async ({ asMaster, asPlayer }) => {
  await Promise.all([asMaster.goto('./#/table'), asPlayer.goto('./#/table')])
  await expect(asPlayer.getByTestId('roll-log')).toHaveAttribute('data-loaded', 'true')
  await expect(asMaster.getByTestId('roll-log')).toHaveAttribute('data-loaded', 'true')
  // Rolls from earlier runs stay in the log: the new one must be a different row
  const previousId = (await topRoll(asPlayer).count()) ? await topRoll(asPlayer).getAttribute('data-roll-id') : null

  await asPlayer.getByTestId('roll-button').click()
  // The 3D die takes a few seconds to land before the roll is recorded
  await expect(topRoll(asPlayer)).not.toHaveAttribute('data-roll-id', previousId ?? '', { timeout: 30_000 })
  await expect(topRoll(asPlayer)).toHaveAttribute('data-profile-id', PLAYER_ID)
  const rollId = await topRoll(asPlayer).getAttribute('data-roll-id')
  const value = (await asPlayer.getByTestId('roll-result-value').textContent())?.trim()
  expect(Number(value)).toBeGreaterThanOrEqual(1)
  expect(Number(value)).toBeLessThanOrEqual(20)

  await expect(topRoll(asMaster)).toHaveAttribute('data-roll-id', rollId ?? '')
  await expect(asMaster.getByTestId('roll-result-value')).toHaveText(value ?? '')
})
