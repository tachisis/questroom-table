import { createClient, REALTIME_SUBSCRIBE_STATES } from '@supabase/supabase-js'
import { test, expect } from './fixtures.ts'
import { PLAYER_ID } from './test-profiles.ts'

const PRESENCE_CHANNEL = 'questroom-table-presence'

test('гость без входа не попадает в список «За столом» и не видит его', async ({ asPlayer }) => {
  const guest = createClient(process.env.VITE_SUPABASE_URL!, process.env.VITE_SUPABASE_PUBLISHABLE_KEY!)
  const statusOf = (isPrivate: boolean) => {
    const channel = guest.channel(PRESENCE_CHANNEL, { config: { private: isPrivate, presence: { key: 'guest' } } })
    const status = new Promise<string>((resolve) => channel.subscribe(resolve))
    return { channel, status }
  }

  try {
    await asPlayer.goto('./#/table')
    await expect(asPlayer.locator(`[data-profile-id="${PLAYER_ID}"][data-status]`)).toHaveAttribute(
      'data-status',
      'online',
    )

    const closed = statusOf(true)
    expect(await closed.status).toBe(REALTIME_SUBSCRIBE_STATES.CHANNEL_ERROR)
    await guest.removeChannel(closed.channel)

    // A public channel with the same name is a different channel: the participants are not in it
    const open = statusOf(false)
    expect(await open.status).toBe(REALTIME_SUBSCRIBE_STATES.SUBSCRIBED)
    expect(await open.channel.track({})).toBe('ok')
    // The state arrives a couple of seconds after joining: give the participants time to show up
    await asPlayer.waitForTimeout(4000)
    const present = Object.keys(open.channel.presenceState())
    expect(present).toContain('guest')
    expect(present).not.toContain(PLAYER_ID)
  } finally {
    await guest.removeAllChannels()
  }
})
