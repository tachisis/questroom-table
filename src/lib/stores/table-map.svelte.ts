// Tokens on the map and «look here» (docs/map.md). The scene itself is in game-table.svelte.ts.
import type { ProfileId } from '../repositories/profiles.ts'
import {
  listMapTokens,
  placeMapToken,
  pointAtMap,
  removeMapToken,
  tokenOwner,
  type MapPoint,
  type MapToken,
  type TokenOwner,
} from '../repositories/table-map.ts'
import { supabase } from '../supabase/client.ts'
import { gameTable } from './game-table.svelte.ts'
import { createReloader, type Reloader } from './reloader.ts'

const POINT_VISIBLE_MS = 4000
// supabase.removeChannel is async: see game-table.svelte.ts
let channelCount = 0

export interface PlacedToken extends MapPoint {
  owner: TokenOwner
  // null until the server has the token
  id: string | null
}

export interface PointedPlace extends MapPoint {
  id: string
  mapId: string
  profileId: ProfileId
}

export const ownerKey = (owner: TokenOwner) => `${owner.kind}:${owner.id}`

let profileId: ProfileId | null = null
let current: { sceneId: string; mapId: string } | null = null
let rows = $state<MapToken[]>([])
// Where this participant has just put a token, until the server has the place
let pendingPlaces = $state<Record<string, { owner: TokenOwner; point: MapPoint }>>({})
// Moves of one token go one at a time, so an older place can never land after a newer one
const moveQueues = new Map<string, Promise<void>>()
let points = $state<PointedPlace[]>([])
const pointTimers = new Set<ReturnType<typeof setTimeout>>()

const noop: Reloader = { reload: async () => {}, dispose: () => {} }
let reloader = noop

const tokens = $derived.by<PlacedToken[]>(() => {
  const placed = rows.map((row) => {
    const owner = tokenOwner(row)
    return { id: row.id, owner, ...(pendingPlaces[ownerKey(owner)]?.point ?? { x: row.x, y: row.y }) }
  })
  const known = new Set(placed.map((token) => ownerKey(token.owner)))
  const added = Object.values(pendingPlaces)
    .filter(({ owner }) => !known.has(ownerKey(owner)))
    .map(({ owner, point }) => ({ id: null, owner, ...point }))
  return [...placed, ...added]
})

function showPoint(point: PointedPlace) {
  // The own point is shown at once and comes back from the server
  if (points.some((item) => item.id === point.id)) return
  points = [...points.filter((item) => item.profileId !== point.profileId), point]
  const timer = setTimeout(() => {
    pointTimers.delete(timer)
    hidePoint(point.id)
  }, POINT_VISIBLE_MS)
  pointTimers.add(timer)
}

function hidePoint(id: string) {
  points = points.filter((item) => item.id !== id)
}

function receivePoint(payload: Record<string, unknown>) {
  const { point_id: id, map_id: mapId, profile_id: author, x, y } = payload
  if (typeof id !== 'string' || typeof mapId !== 'string' || typeof author !== 'string') return
  if (typeof x !== 'number' || typeof y !== 'number' || mapId !== current?.mapId) return
  showPoint({ id, mapId, profileId: author, x, y })
}

export function initTableMap(currentProfileId: ProfileId) {
  profileId = currentProfileId
  current = null
  rows = []
  pendingPlaces = {}
  points = []

  const tokenReloader = createReloader(
    async () => {
      const target = current
      return { target, rows: target ? await listMapTokens(supabase, target.sceneId, target.mapId) : [] }
    },
    (value) => {
      if (value.target === current) rows = value.rows
    },
    (error) => gameTable.reportError(error),
  )
  reloader = tokenReloader
  const reload = () => void tokenReloader.reload()

  // An ambush, a hidden map and an NPC taken off the table change what is visible without an event of the token
  let channel = supabase.channel(`questroom-map-tokens-${++channelCount}`)
  for (const table of ['map_tokens', 'scenes', 'scene_npcs'] as const) {
    channel = channel.on('postgres_changes', { event: '*', schema: 'public', table }, reload)
  }
  // Private: only the database writes to it, see point_at_map
  const pointChannel = supabase
    .channel('questroom-table-map', { config: { private: true } })
    .on('broadcast', { event: 'point' }, ({ payload }) => receivePoint(payload))

  let stopped = false
  const subscribe = () => {
    if (stopped) return
    channel.subscribe((status) => {
      if (status === 'SUBSCRIBED') reload()
    })
    pointChannel.subscribe()
  }
  // A channel joined before the socket has the session token is a guest's
  supabase.realtime.setAuth().then(subscribe, subscribe)

  return () => {
    stopped = true
    tokenReloader.dispose()
    for (const timer of pointTimers) clearTimeout(timer)
    pointTimers.clear()
    void supabase.removeChannel(channel)
    void supabase.removeChannel(pointChannel)
  }
}

// The map this participant sees now. null: no scene, no map, or the map is hidden from them.
export function syncTableMap(sceneId: string | null, mapId: string | null) {
  const next = sceneId && mapId ? { sceneId, mapId } : null
  if (next?.sceneId === current?.sceneId && next?.mapId === current?.mapId) return
  current = next
  rows = []
  pendingPlaces = {}
  points = []
  void reloader.reload()
}

export const tableMap = {
  get tokens() {
    return tokens
  },
  get points() {
    return points
  },

  async place(owner: TokenOwner, point: MapPoint) {
    const target = current
    if (!target) return
    const key = ownerKey(owner)
    // Compared by identity: a later move to the same place is still a different one. Raw objects, not $state proxies.
    const move = { owner, point }
    pendingPlaces = { ...pendingPlaces, [key]: move }
    const isLatest = () => moveQueues.get(key) === queued
    const queued = (moveQueues.get(key) ?? Promise.resolve()).then(async () => {
      // A newer move is already waiting, or the map is another one
      if (!isLatest() || current !== target) return
      try {
        const saved = await placeMapToken(supabase, target.mapId, owner, point.x, point.y)
        if (current === target) rows = [...rows.filter((row) => row.id !== saved.id), saved]
      } catch (error) {
        gameTable.reportError(error)
      }
      if (isLatest() && current === target) {
        const { [key]: _saved, ...rest } = pendingPlaces
        pendingPlaces = rest
      }
      await reloader.reload()
    })
    moveQueues.set(key, queued)
    await queued
    if (isLatest()) moveQueues.delete(key)
  },

  async remove(owner: TokenOwner) {
    // A move on its way would put the token back
    await moveQueues.get(ownerKey(owner))
    const row = rows.find((item) => ownerKey(tokenOwner(item)) === ownerKey(owner))
    if (!row) return
    rows = rows.filter((item) => item.id !== row.id)
    try {
      await removeMapToken(supabase, row.id)
    } catch (error) {
      gameTable.reportError(error)
    }
    await reloader.reload()
  },

  async point({ x, y }: MapPoint) {
    if (!current || !profileId) return
    const point = { id: crypto.randomUUID(), mapId: current.mapId, profileId, x, y }
    showPoint(point)
    try {
      await pointAtMap(supabase, point.mapId, point.id, x, y)
    } catch (error) {
      hidePoint(point.id)
      gameTable.reportError(error)
    }
  },
}
