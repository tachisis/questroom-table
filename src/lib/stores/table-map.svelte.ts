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
import { openChannel } from '../supabase/realtime.ts'
import { toAppError } from '../supabase/errors.ts'
import { auth } from './auth.svelte.ts'
import { gameTable, OFFLINE_ACTION } from './game-table.svelte.ts'
import { createReloader, type Reloader } from './reloader.ts'
import { signalRecipient } from '../view-as/view-as.ts'

const POINT_VISIBLE_MS = 4000
// supabase.removeChannel is async: see game-table.svelte.ts
let channelCount = 0

export interface PlacedToken extends MapPoint {
  owner: TokenOwner
}

export interface PointedPlace extends MapPoint {
  id: string
  mapId: string
  profileId: ProfileId
}

export const ownerKey = (owner: TokenOwner) => `${owner.kind}:${owner.id}`

interface OpenMap {
  sceneId: string
  mapId: string
}

let profileId: ProfileId | null = null
let current = $state.raw<OpenMap | null>(null)
let rows = $state<MapToken[]>([])
// What this participant has just done with a token, until the server has it. null: taken off the map.
// Kept by map and outlives the table: a move still on its way must reach the server and must not flash back.
let pendingMoves = $state.raw<Record<string, { map: OpenMap; owner: TokenOwner; point: MapPoint | null }>>({})
// Changes of one token go one at a time, so an older one can never land after a newer one
const moveQueues = new Map<string, Promise<void>>()
let points = $state<PointedPlace[]>([])
const pointTimers = new Set<ReturnType<typeof setTimeout>>()
// The last point of each author on a map this participant has not opened yet: right after a map switch the point
// comes sooner than the new map
const earlyPoints = new Map<ProfileId, { point: PointedPlace; receivedAt: number }>()
// Own points come back from the server: by then a newer one may be shown, or the time of this one is over
const sentPointIds = new Set<string>()
// One at a time, so that everybody sees the last one last
let pointQueue: Promise<void> = Promise.resolve()

const noop: Reloader = { reload: async () => {}, dispose: () => {} }
let reloader = noop

const isOpen = (map: OpenMap) => map.sceneId === current?.sceneId && map.mapId === current.mapId

const tokens = $derived.by<PlacedToken[]>(() => {
  const moves = new Map(
    Object.values(pendingMoves)
      .filter(({ map }) => isOpen(map))
      .map((move) => [ownerKey(move.owner), move]),
  )
  const known = rows.filter((row) => !moves.has(ownerKey(tokenOwner(row))))
  return [
    ...known.map((row) => ({ owner: tokenOwner(row), x: row.x, y: row.y })),
    ...[...moves.values()].flatMap(({ owner, point }) => (point ? [{ owner, ...point }] : [])),
  ]
})

function showPoint(point: PointedPlace) {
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
  if (typeof x !== 'number' || typeof y !== 'number' || sentPointIds.has(id)) return
  const point = { id, mapId, profileId: author, x, y }
  earlyPoints.delete(author)
  if (mapId === current?.mapId) showPoint(point)
  else earlyPoints.set(author, { point, receivedAt: Date.now() })
}

export function initTableMap(currentProfileId: ProfileId) {
  if (profileId !== currentProfileId) pendingMoves = {}
  profileId = currentProfileId
  current = null
  rows = []
  points = []
  earlyPoints.clear()

  const tokenReloader = createReloader(
    async () => {
      const target = current
      return { target, rows: target ? await listMapTokens(supabase, target.sceneId, target.mapId) : [] }
    },
    (value) => {
      if (value.target ? isOpen(value.target) : !current) rows = value.rows
    },
    (error) => {
      // The strip under the header says it already
      if (auth.connectionError && toAppError(error).kind === 'network') console.error(error)
      else gameTable.reportError(error)
    },
    () => current && `map-tokens:${current.sceneId}:${current.mapId}`,
  )
  reloader = tokenReloader
  const reload = () => void tokenReloader.reload()

  // An ambush, a hidden map and an NPC taken off the table change what is visible without an event of the token.
  // All of them update the scene.
  const closeTokens = openChannel(supabase, `questroom-map-tokens-${++channelCount}`, {
    listen: (channel) => {
      for (const table of ['map_tokens', 'scenes'] as const) {
        channel.on('postgres_changes', { event: '*', schema: 'public', table }, reload)
      }
    },
    onStatus: (status) => {
      if (status === 'SUBSCRIBED') reload()
    },
  })
  // Private and the participant's own: only the database writes to it, see point_at_map
  const closePoints = openChannel(supabase, `questroom-table-map:${signalRecipient(currentProfileId)}`, {
    params: { config: { private: true } },
    listen: (channel) => channel.on('broadcast', { event: 'point' }, ({ payload }) => receivePoint(payload)),
  })

  return () => {
    tokenReloader.dispose()
    for (const timer of pointTimers) clearTimeout(timer)
    pointTimers.clear()
    closeTokens()
    closePoints()
  }
}

// The map this participant sees now. null: no scene, no map, or the map is hidden from them.
export function syncTableMap(sceneId: string | null, mapId: string | null) {
  const next = sceneId && mapId ? { sceneId, mapId } : null
  if (next?.sceneId === current?.sceneId && next?.mapId === current?.mapId) return
  current = next
  rows = []
  points = []
  for (const [author, { point, receivedAt }] of earlyPoints) {
    if (point.mapId !== next?.mapId) continue
    earlyPoints.delete(author)
    if (Date.now() - receivedAt < POINT_VISIBLE_MS) showPoint(point)
  }
  void reloader.reload()
}

async function changeToken(owner: TokenOwner, point: MapPoint | null) {
  const map = current
  if (!map) return
  if (auth.connectionError) return gameTable.showMessage(OFFLINE_ACTION)
  const author = profileId
  const key = `${map.sceneId}:${map.mapId}:${ownerKey(owner)}`
  pendingMoves = { ...pendingMoves, [key]: { map, owner, point } }
  // The NPC may still be on its way to the table or into the ambush, and the map to the table
  const tableReady = gameTable.whenTableSaved(owner.kind === 'npc' ? owner.id : null)
  const isLatest = () => moveQueues.get(key) === queued
  const queued = (moveQueues.get(key) ?? Promise.resolve()).then(async () => {
    // A newer change is already waiting, or somebody else has signed in here
    if (!isLatest() || profileId !== author) return
    try {
      if (!point) {
        await removeMapToken(supabase, map, owner)
        if (isOpen(map)) rows = rows.filter((row) => ownerKey(tokenOwner(row)) !== ownerKey(owner))
      } else if (await tableReady) {
        const saved = await placeMapToken(supabase, map.mapId, owner, point.x, point.y)
        if (isOpen(map)) rows = [...rows.filter((row) => row.id !== saved.id), saved]
      }
      // Otherwise the reason is already on the screen, and a token of an NPC that failed to hide must not move
    } catch (error) {
      gameTable.reportError(error)
    }
    if (isLatest()) {
      const { [key]: _saved, ...rest } = pendingMoves
      pendingMoves = rest
    }
    void reloader.reload()
  })
  moveQueues.set(key, queued)
  await queued
  if (isLatest()) moveQueues.delete(key)
}

export const tableMap = {
  get tokens() {
    return tokens
  },
  get points() {
    return points
  },

  place(owner: TokenOwner, point: MapPoint) {
    return changeToken(owner, point)
  },

  remove(owner: TokenOwner) {
    return changeToken(owner, null)
  },

  async point({ x, y }: MapPoint) {
    if (!current || !profileId) return
    if (auth.connectionError) return gameTable.showMessage(OFFLINE_ACTION)
    const point = { id: crypto.randomUUID(), mapId: current.mapId, profileId, x, y }
    sentPointIds.add(point.id)
    showPoint(point)
    const tableReady = gameTable.whenTableSaved(null)
    pointQueue = pointQueue.then(async () => {
      try {
        if (await tableReady) await pointAtMap(supabase, point.mapId, point.id, x, y)
        else hidePoint(point.id)
      } catch (error) {
        hidePoint(point.id)
        gameTable.reportError(error)
      }
    })
    await pointQueue
  },
}
