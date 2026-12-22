import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { test, expect } from './fixtures.ts'
import type { Database } from '../src/lib/supabase/database.types.ts'

function parseAccessToken(value: string | null): string {
  if (!value) throw new Error('Master storageState has no Supabase session')
  const session: unknown = JSON.parse(value)
  if (typeof session !== 'object' || session === null || !('access_token' in session)) {
    throw new Error('Master storageState has an invalid Supabase session')
  }
  if (typeof session.access_token !== 'string') throw new Error('Master storageState has no access token')
  return session.access_token
}

let client: SupabaseClient<Database> | null = null
let locationId: string | null = null
let sceneId: string | null = null
let sceneStarted = false

// Every step runs even if an earlier one fails: a scene left active breaks the next runs
test.afterEach(async () => {
  if (!client) return
  const db = client
  const errors: unknown[] = []
  async function cleanUp(step: () => PromiseLike<{ error: unknown }>) {
    try {
      const { error } = await step()
      if (error) errors.push(error)
    } catch (error) {
      errors.push(error)
    }
  }

  if (sceneId && sceneStarted) await cleanUp(() => db.rpc('complete_active_scene'))
  if (sceneId) {
    const id = sceneId
    await cleanUp(() => db.rpc('delete_scene', { p_scene_id: id }))
  }
  if (locationId) {
    const id = locationId
    await cleanUp(() => db.from('locations').delete().eq('id', id))
  }

  client = null
  locationId = null
  sceneId = null
  sceneStarted = false
  if (errors.length) throw new AggregateError(errors, 'e2e cleanup failed, remove e2e-* rows by hand')
})

test('запуск сцены мастером убирает у игрока экран ожидания без перезагрузки', async ({ asMaster, asPlayer }) => {
  await Promise.all([asMaster.goto('./#/table'), asPlayer.goto('./#/table')])
  const url = process.env.VITE_SUPABASE_URL!
  const publishableKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY!
  const storageKey = `sb-${new URL(url).hostname.split('.')[0]}-auth-token`
  const storedSession = await asMaster.evaluate((key) => localStorage.getItem(key), storageKey)
  const accessToken = parseAccessToken(storedSession)

  client = createClient<Database>(url, publishableKey, { accessToken: async () => accessToken })
  await expect(asPlayer.getByTestId('table-screen')).toHaveAttribute('data-scene-state', 'waiting')

  const prefix = `e2e-${Date.now()}-`
  const { data: location, error: locationError } = await client
    .from('locations')
    .insert({ title: `${prefix}location` })
    .select('id')
    .single()
  if (locationError) throw locationError
  locationId = location.id

  const { data: scene, error: sceneError } = await client
    .from('scenes')
    .insert({ location_id: location.id, title: `${prefix}scene` })
    .select('id')
    .single()
  if (sceneError) throw sceneError
  sceneId = scene.id

  const { error: startError } = await client.rpc('start_scene', { p_scene_id: scene.id })
  if (startError) throw startError
  sceneStarted = true

  await expect(asPlayer.getByTestId('table-screen')).toHaveAttribute('data-scene-state', 'active')
})
