import { test, expect } from './fixtures.ts'

// Rolls are shared by everyone at the table, so the test runs in the `write` project, one at a time.
// Needs migration 20261220000100_game_table.sql on the test project.
test('бросок Дэна появляется в журнале у мастера без перезагрузки', async ({ asMaster, asPlayer }) => {
  await Promise.all([asMaster.goto('./#/table'), asPlayer.goto('./#/table')])
  await expect(asPlayer.getByTestId('rolls-pane')).toBeVisible()
  await expect(asMaster.getByTestId('rolls-pane')).toBeVisible()

  await asPlayer.getByTestId('roll-button').click()
  const denLog = asPlayer.getByTestId('roll-log').locator('li').first()
  await expect(denLog).toHaveAttribute('data-profile-id', 'den')
  const value = (await asPlayer.getByTestId('roll-result-value').textContent())?.trim()
  expect(Number(value)).toBeGreaterThanOrEqual(1)
  expect(Number(value)).toBeLessThanOrEqual(20)

  const masterLog = asMaster.getByTestId('roll-log').locator('li').first()
  await expect(masterLog).toHaveAttribute('data-profile-id', 'den')
  await expect(asMaster.getByTestId('roll-result-value')).toHaveText(value ?? '')
})
