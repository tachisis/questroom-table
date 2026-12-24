import type { Page } from '@playwright/test'
import { clientFor, test, expect } from './fixtures.ts'
import { PLAYER_ID } from './test-profiles.ts'

// Rolls are shared by everyone at the table, so the test runs in the `write` project, one at a time.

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

async function openTables(...pages: Page[]) {
  await Promise.all(pages.map((page) => page.goto('./#/table')))
  for (const page of pages) await expect(page.getByTestId('roll-log')).toHaveAttribute('data-loaded', 'true')
}

test('куб у остальных падает, пока куб бросавшего ещё в воздухе', async ({ asMaster, asPlayer }) => {
  test.setTimeout(90_000)
  await openTables(asMaster, asPlayer)
  const own = asPlayer.getByTestId('die-layer')
  const seen = asMaster.getByTestId('die-layer')
  // The channel of the master must be listening before the roll
  await expect(async () => {
    await expect(asPlayer.getByTestId('roll-button')).toBeEnabled({ timeout: 15_000 })
    await asPlayer.getByTestId('roll-button').click()
    await expect(seen).toHaveAttribute('data-own', 'false', { timeout: 5000 })
    expect(await own.getAttribute('data-die-value')).toBeNull()
  }).toPass({ timeout: 40_000 })
  // The falls differ in length and a landed die is soon removed, so neither may wait for the other
  const landedValue = async (die: typeof own) => {
    const landed = die.and(die.page().locator('[data-die-value]'))
    return landed.getAttribute('data-die-value', { timeout: 20_000 })
  }
  const [ownValue, seenValue] = await Promise.all([landedValue(own), landedValue(seen)])
  expect(ownValue).toMatch(/\d/)
  expect(seenValue).toBe(ownValue)
})

test('подпись броска видят все и она не переходит на следующий бросок', async ({ asMaster, asPlayer }) => {
  test.setTimeout(60_000)
  // The player's own value is chosen at once; the master still sees the die fall
  await asPlayer.emulateMedia({ reducedMotion: 'reduce' })
  await openTables(asMaster, asPlayer)
  // The channel of the master must be listening before the roll
  await expect(async () => {
    const before = await topRoll(asPlayer)
      .getAttribute('data-roll-id', { timeout: 1000 })
      .catch(() => null)
    await asPlayer.getByTestId('roll-label-select').selectOption('custom')
    await asPlayer.getByTestId('roll-label-text').fill('прыгаю через забор')
    await asPlayer.getByTestId('roll-button').click()
    await expect(topRoll(asPlayer)).not.toHaveAttribute('data-roll-id', before ?? '')
    await expect(asMaster.getByTestId('die-layer')).toHaveAttribute('data-own', 'false', { timeout: 5000 })
  }).toPass({ timeout: 40_000 })
  await expect(topRoll(asPlayer).getByTestId('roll-log-label')).toHaveText('прыгаю через забор')
  await expect(asPlayer.getByTestId('roll-label-select')).toHaveValue('')

  // The known number waits for the die, then everyone has the same roll
  const rollId = await topRoll(asPlayer).getAttribute('data-roll-id')
  const value = (await asPlayer.getByTestId('roll-result-value').textContent())!.trim()
  await expect(asMaster.getByTestId('die-layer')).toHaveAttribute('data-die-value', value)
  await expect(topRoll(asMaster)).toHaveAttribute('data-roll-id', rollId!)
  await expect(topRoll(asMaster).getByTestId('roll-log-label')).toHaveText('прыгаю через забор')
  await expect(asMaster.getByTestId('die-layer')).toHaveCount(0)
})

test('мастер запрашивает бросок, игрок бросает, запрос закрывается; второй запрос мастер отменяет', async ({
  asMaster,
  asPlayer,
}) => {
  for (const page of [asMaster, asPlayer]) await page.emulateMedia({ reducedMotion: 'reduce' })
  await openTables(asMaster, asPlayer)
  const pill = asMaster.locator(`[data-testid="roll-request-pill"][data-profile-id="${PLAYER_ID}"]`)

  async function askPlayer(option: string) {
    await asMaster.getByTestId('roll-request-open').click()
    // «Все» is on: the first press clears everyone
    await asMaster.locator('[data-testid="roll-request-recipient"][data-profile-id="all"]').click()
    await asMaster.locator(`[data-testid="roll-request-recipient"][data-profile-id="${PLAYER_ID}"]`).click()
    await expect(asMaster.getByTestId('roll-request-send')).toBeDisabled()
    await asMaster.getByTestId('roll-request-form').getByTestId('roll-label-select').selectOption(option)
    await asMaster.getByTestId('roll-request-send').click()
    await expect(asMaster.getByTestId('roll-request-form')).toHaveCount(0)
    await expect(pill).toBeVisible()
    await expect(asPlayer.getByTestId('roll-request')).toBeVisible()
  }

  try {
    await askPlayer('stat:mental')
    await asPlayer.getByTestId('roll-button').click()
    await expect(asPlayer.getByTestId('roll-request')).toHaveCount(0)
    await expect(pill).toHaveCount(0)
    // «Менталка 6»: the stat stands with its value
    await expect(topRoll(asMaster).getByTestId('roll-log-label')).toHaveText(/ \d+$/)
    await expect(topRoll(asMaster)).toHaveAttribute('data-profile-id', PLAYER_ID)

    await askPlayer('stat:sleep')
    await pill.getByTestId('roll-request-cancel').click()
    await expect(asPlayer.getByTestId('roll-request')).toHaveCount(0)
  } finally {
    const client = await clientFor(asMaster)
    await client.from('roll_requests').delete().eq('profile_id', PLAYER_ID)
  }
})

test('скрытый бросок видит только мастер, пока не откроет', async ({ asMaster, asPlayer }) => {
  for (const page of [asMaster, asPlayer]) await page.emulateMedia({ reducedMotion: 'reduce' })
  await openTables(asMaster, asPlayer)
  const playerTopBefore = (await topRoll(asPlayer).count()) ? await topRoll(asPlayer).getAttribute('data-roll-id') : ''

  await asMaster.getByTestId('hidden-roll-button').click()
  await expect(topRoll(asMaster)).toHaveAttribute('data-hidden', 'true')
  const rollId = (await topRoll(asMaster).getAttribute('data-roll-id'))!
  const value = (await topRoll(asMaster).getByTestId('roll-log-value').textContent())!.trim()

  const player = await clientFor(asPlayer)
  expect((await player.from('hidden_rolls').select('id')).data).toEqual([])
  expect((await player.rpc('reveal_hidden_roll', { p_id: rollId })).error?.code).toBe('42501')
  await asPlayer.reload()
  await expect(asPlayer.getByTestId('roll-log')).toHaveAttribute('data-loaded', 'true')
  if (playerTopBefore) await expect(topRoll(asPlayer)).toHaveAttribute('data-roll-id', playerTopBefore)

  const reveal = topRoll(asMaster).getByTestId('roll-reveal')
  await reveal.click()
  await expect(reveal).toHaveAttribute('data-confirm', 'true')
  await reveal.click()
  await expect(topRoll(asMaster)).toHaveAttribute('data-hidden', 'false')
  await expect(topRoll(asPlayer)).toHaveAttribute('data-roll-id', rollId)
  await expect(topRoll(asPlayer).getByTestId('roll-log-value')).toHaveText(value)
})
