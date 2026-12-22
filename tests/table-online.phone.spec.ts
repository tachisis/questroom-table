import { clientFor, test, expect } from './fixtures.ts'

// The phone against the test database: signals, hidden sender, rights. Everything belongs to an e2e NPC,
// so deleting it removes the messages and the contact as well.
test.describe.configure({ timeout: 90_000 })

// In a hook: after a timeout Playwright still runs it, unlike a finally block
let removeNpc: (() => Promise<void>) | null = null
test.afterEach(async () => {
  await removeNpc?.()
  removeNpc = null
})

test('NPC не из книжки приходит Дэну неизвестным, получает ответ, имя и пропадает вместе с NPC', async ({
  asMaster,
  asPlayer,
}) => {
  await Promise.all([asMaster.goto('./#/scene-editor'), asPlayer.goto('./#/characters')])
  const master = await clientFor(asMaster)
  const den = await clientFor(asPlayer)
  const name = `e2e-${Date.now()}-npc`
  const { data: npc, error } = await master.from('npcs').insert({ name, occupation: 'e2e' }).select('id').single()
  if (error) throw error
  const npcKey = `npc:${npc.id}`

  removeNpc = async () => {
    const { error } = await master.from('npcs').delete().eq('id', npc.id)
    if (error) throw error
  }

  const messageId = crypto.randomUUID()
  const send = () =>
    master.rpc('send_phone_message', {
      p_self: npcKey,
      p_recipients: [{ id: messageId, to: 'player:den' }],
      p_body: 'e2e из темноты',
    })
  expect((await send()).error).toBeNull()
  // The same id again is the same message
  expect((await send()).error).toBeNull()

  await expect(asPlayer.getByTestId('phone-notification')).toBeVisible()
  await asPlayer.getByTestId('phone-notification-open').click()
  const bubble = asPlayer.locator(`[data-testid="message-bubble"][data-message-id="${messageId}"]`)
  await expect(bubble).toHaveCount(1)

  // Nothing the server gives Den tells who this is
  const threads = await den.rpc('list_phone_threads', { p_owner: 'player:den' })
  const answer = JSON.stringify(threads.data)
  expect(answer).toContain('e2e из темноты')
  expect(answer).not.toContain(npc.id)
  expect(answer).not.toContain(name)
  expect((await den.from('phone_messages').select('id')).data).toEqual([])
  expect((await den.from('phone_contacts').select('id')).data).toEqual([])

  // Rights: not as an NPC, not to the master, not somebody else's phone, no deletion
  const asNpc = await den.rpc('send_phone_message', {
    p_self: npcKey,
    p_recipients: [{ id: crypto.randomUUID(), to: 'player:kolya' }],
    p_body: 'e2e',
  })
  expect(asNpc.error).not.toBeNull()
  const toMaster = await den.rpc('send_phone_message', {
    p_self: 'player:den',
    p_recipients: [{ id: crypto.randomUUID(), to: 'player:master' }],
    p_body: 'e2e',
  })
  expect(toMaster.error).not.toBeNull()
  expect((await den.rpc('list_phone_threads', { p_owner: 'player:kolya' })).error).not.toBeNull()
  expect((await den.rpc('delete_phone_message', { p_id: messageId })).error).not.toBeNull()

  await asPlayer.getByTestId('phone-input').fill('e2e кто это?')
  await asPlayer.getByTestId('phone-input').press('Shift+Enter')
  await asPlayer.getByTestId('phone-input').pressSequentially('ответь')
  await asPlayer.getByTestId('phone-input').press('Enter')
  await expect(asMaster.getByTestId('phone-notification')).toBeVisible()
  await asMaster.getByTestId('phone-notification-open').click()
  await expect(asMaster.getByTestId('phone-dialog')).toHaveAttribute('data-owner', 'master')
  await expect(asMaster.locator('[data-testid="message-bubble"][data-side="incoming"]')).toHaveCount(1)
  // The line break reaches the other side
  const saved = await master.from('phone_messages').select('body').eq('recipient_npc_id', npc.id)
  expect(saved.data).toEqual([{ body: 'e2e кто это?\nответь' }])

  // Den saves the number under his own name; the master sees it with the real one
  await asPlayer.getByTestId('phone-contact-save-open').click()
  await asPlayer.getByTestId('phone-contact-name').fill('e2e голос')
  await asPlayer.getByTestId('phone-contact-save').click()
  await expect(asPlayer.getByTestId('phone-chat-title')).toHaveText('e2e голос')
  const contacts = await den.rpc('list_phone_contacts', { p_self: 'player:den' })
  expect(contacts.data).toContainEqual(expect.objectContaining({ kind: 'anon' }))
  expect(contacts.data).toContainEqual(expect.objectContaining({ kind: 'unknown', name: 'e2e голос' }))
  expect(JSON.stringify(contacts.data)).not.toContain(name)
  const seen = await master.rpc('list_phone_messages', { p_self: 'player:den', p_peer: npcKey })
  expect(seen.data).toMatchObject({ peer: { kind: 'unknown', name: 'e2e голос', real_name: name } })

  const book = await master.rpc('set_phone_contact', { p_profile_id: 'den', p_npc_id: npc.id, p_in_book: true })
  expect(book.error).toBeNull()
  await expect(asPlayer.getByTestId('phone-chat-title')).toHaveText(name)

  expect((await master.rpc('delete_phone_message', { p_id: messageId })).error).toBeNull()
  await expect(bubble).toHaveCount(0)

  // The open conversation is gone with the NPC
  await removeNpc()
  await expect(asPlayer.getByTestId('phone-dialog')).toHaveAttribute('data-screen', 'messages')
})
