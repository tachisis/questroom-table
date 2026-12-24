import { clientFor, test, expect } from './fixtures.ts'

// scene-editor.spec.ts answers for the server itself, so what the real one accepts is checked here
test('показатели и заметки NPC записываются в базу и после первого сохранения', async ({ asMaster: page }) => {
  await page.goto('./#/scene-editor')
  const client = await clientFor(page)
  const name = `e2e-${Date.now()}-npc`
  try {
    await page.getByTestId('scene-editor-tab-npcs').click()
    await page.getByTestId('scene-editor-create-button').click()
    await page.getByTestId('scene-editor-title-input').fill(name)
    await page.getByTestId('scene-editor-alias-input').fill('Кличка')
    await page.getByTestId('scene-editor-notes-input').fill('Заметка')
    const save = page.getByTestId('scene-editor-save-button')
    await save.click()
    await expect(page.getByTestId('scene-editor-npc-alias')).toHaveText('Кличка')
    await expect(save).toHaveAttribute('data-save-state', 'saved')

    await page.locator('[data-testid="scene-editor-stat-sleep"] [data-dot="3"]').click()
    await expect
      .poll(async () => (await client.from('npcs').select('sleep').eq('name', name).single()).data?.sleep)
      .toBe(3)
    await expect(save).toHaveAttribute('data-save-state', 'saved')
    await expect(page.getByTestId('scene-editor-feedback')).toHaveCount(0)
    await expect(page.getByTestId('scene-editor-npc-alias')).toHaveText('Кличка')

    await page.reload()
    await page.getByTestId('scene-editor-tab-npcs').click()
    await page.getByTestId('scene-editor-list-item').filter({ hasText: name }).click()
    await expect(page.getByTestId('scene-editor-stat-sleep')).toHaveAttribute('data-value', '3')
    await expect(page.getByTestId('scene-editor-notes-input')).toHaveValue('Заметка')
  } finally {
    const { error } = await client.from('npcs').delete().eq('name', name)
    expect(error).toBeNull()
  }
})
