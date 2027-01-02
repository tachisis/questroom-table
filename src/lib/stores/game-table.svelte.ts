// Everything the game table shows besides table_state (see table-state.svelte.ts) and Presence.
// Realtime events are a signal to re-read through the repository (docs/architecture.md).
import type { RealtimeChannel } from '@supabase/supabase-js'
import type { ProfileId } from '../repositories/profiles.ts'
import { setLocationMapOpen } from '../repositories/locations.ts'
import {
  addSceneNpc,
  adjustPlayerStat,
  cancelRollRequests,
  completeTableScene,
  createHiddenRoll,
  createScenePhoto,
  getSceneNotes,
  listCharacterNotes,
  listHiddenRolls,
  listNpcNotes,
  listReadyScenes,
  listRecentRolls,
  listRollRequests,
  listTableCharacters,
  listRecentStatChanges,
  listTableNpcs,
  loadActiveScene,
  removeSceneNpc,
  requestRolls,
  revealHiddenRoll,
  saveCharacterNotes,
  saveNpcNotes,
  saveSceneLine,
  saveSceneNotes,
  saveScenePlayers,
  selectSceneMap,
  setCharacterStat,
  setNpcRevealed,
  setNpcStat,
  setSceneNpcAmbush,
  setScenePhotoHidden,
  showScenePhoto,
  startTableScene,
  type ActiveSceneData,
  type HiddenRoll,
  type PhotoShow,
  type PhotoSource,
  type ReadyScene,
  type RollLabel,
  type RollRequest,
  type SceneNpc,
  type StatChange,
  type StatKey,
  type TableCharacter,
  type TableNpc,
  type TableRoll,
  ROLL_LOG_LIMIT,
} from '../repositories/game-table.ts'
import { showHandoutOnTable } from '../repositories/handouts.ts'
import {
  addLocationPhoto,
  moveScenePhotoToLocation,
  setLocationPhotoOpen,
  showLocationPhoto,
} from '../repositories/location-photos.ts'
import { toAppError } from '../supabase/errors.ts'
import { supabase } from '../supabase/client.ts'
import { openChannel } from '../supabase/realtime.ts'
import { auth } from './auth.svelte.ts'
import { startKeeping } from './last-read.ts'
import { profiles } from './profiles.svelte.ts'
import { createReloader as createStoreReloader, type Reloader } from './reloader.ts'
import { rollOutbox, type OutboxRoll } from './roll-outbox.svelte.ts'
import { tableState } from './table-state.svelte.ts'

const ERROR_VISIBLE_MS = 6000
export const OFFLINE_ACTION = 'Нет связи с сервером. Это можно будет сделать, когда она вернётся.'
const STAT_HIGHLIGHT_MS = 5000
// A reopened table shows only the changes of the last minutes
const OLD_STAT_CHANGE_MS = 10 * 60_000
// supabase.removeChannel is async: a remount in the same tick would get the old, already subscribed channel back
let channelCount = 0

// A row of the roll log. Only the master ever gets hidden ones. A waiting one is still in this browser only.
export type LogRoll = Omit<TableRoll, 'player_ids'> & { hidden: boolean; waiting: boolean }

// Where new photos go, fixed when the files are chosen: the scene may change while they are being uploaded
export interface PhotoTarget {
  source: PhotoSource
  sceneId: string
  locationId: string
}

export type StatTarget = { kind: 'character'; profileId: string } | { kind: 'npc'; npcId: string }

let profileId = $state<ProfileId | null>(null)
let isMaster = $state(false)
let activeSceneId = $state<string | null>(null)
let sceneData = $state<ActiveSceneData | null>(null)
let sceneLoaded = $state(false)
// The scene on the table could not be read, and there is nothing of it to show
let sceneFailed = $state(false)
let npcs = $state<TableNpc[]>([])
let characters = $state<TableCharacter[]>([])
let characterNotes = $state<Map<string, string>>(new Map())
let npcNotes = $state<Map<string, string>>(new Map())
// Until the notes are read, an empty field would overwrite them with the first keystroke
let characterNotesLoaded = $state(false)
let npcNotesLoaded = $state(false)
let sceneNotes = $state<{ sceneId: string; content: string } | null>(null)
let sceneNotesLoadFailed = $state(false)
// Player only: the fresh changes of the own stats, and the ones that came while the table was open
let statChanges = $state<StatChange[]>([])
// The number grows with every change, so that the fade starts over even when the direction is the same
let statHighlights = $state<Partial<Record<StatKey, number>>>({})
let statHighlightCount = 0
// Changes the player has seen on the stats. Outlives the views, which replace each other when the window changes
let seenStatChangeIds = $state<string[]>([])
// Reasons the player has closed, by the change that brought them. Outlives the views too
let closedStatReasonIds = $state<string[]>([])
const statHighlightTimers = new Map<StatKey, ReturnType<typeof setTimeout>>()
let rolls = $state<TableRoll[]>([])
let rollsLoaded = $state(false)
let hiddenRolls = $state<HiddenRoll[]>([])
let rollRequests = $state<RollRequest[]>([])
// Somebody else's roll whose die has yet to fall here (docs/rolls.md, «Падение куба»)
let arrivedRoll = $state<TableRoll | null>(null)
// This participant's own die is on the table: other rolls go straight to the log
let throwing = false
// Rolls that Realtime has announced and the re-read has not brought yet. Without an announcement a roll is old:
// it came with the first read or after a lost connection, and its die does not fall.
const announcedRollIds = new Set<string>()
// Rolls whose die this page has already dropped: the own ones and the hidden ones it reveals. They outlive the table,
// because an event may come after the participant has left it and come back.
const droppedRollIds = new Set<string>()
// Somebody else's fresh rolls: written down at the press of the button, they stay out of the log until the die of
// their roller must have landed (a fall takes 5 s at most, see d20-die.ts) or its copy has landed here
const ROLL_FALL_MS = 5000
let heldRollIds = $state<string[]>([])
const rollLog = $derived.by<LogRoll[]>(() => {
  const shared = rolls.map((roll) => ({ ...roll, hidden: false, waiting: false }))
  // A roll that has just been revealed or sent may be in both lists until the re-read
  const sharedIds = new Set(rolls.map((roll) => roll.id))
  const hidden = hiddenRolls
    .filter((roll) => !sharedIds.has(roll.id))
    .map((roll) => ({ ...roll, profile_id: 'master', stat_value: null, hidden: true, waiting: false }))
  const saved = hidden.length
    ? [...shared, ...hidden].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
    : shared
  // On top whatever the clock of the device says: the server gives them the time when they reach it
  const waiting = rollOutbox.waiting
    .filter((roll) => !sharedIds.has(roll.id))
    .map((roll) => ({
      id: roll.id,
      created_at: roll.createdAt,
      profile_id: profileId ?? '',
      value: roll.value,
      label: roll.label?.text ?? null,
      stat_value: null,
      hidden: false,
      waiting: true,
    }))
  return waiting.length ? [...waiting, ...saved] : saved
})
let readyScenes = $state<ReadyScene[]>([])
let readyScenesLoaded = $state(false)
let pendingStats = $state<Record<string, number>>({})
// Writes to one stat go one at a time, so an older click can never land after a newer one
const statQueues = new Map<string, Promise<void>>()
// NPCs the master has just put on or taken off the table, by scene and NPC, until the server has the change
const pendingNpcs = new Map<string, { sceneId: string; npcId: string; onTable: boolean; ambush: boolean }>()
// Adding and removing one NPC go one at a time: a parallel insert can overtake the delete before it and be lost
// The result: whether the change has reached the server.
const npcQueues = new Map<string, Promise<boolean>>()
// Map switches and the access of maps go one at a time, in one queue: the last click wins, and a map hidden right
// after it was chosen must not be opened by the switch
let mapQueue: Promise<boolean> | undefined
// Until the server has them: the last map chosen, and the last access asked for each map
let pendingMap: { sceneId: string; mapId: string } | null = null
const pendingMapAccess = new Map<string, { isOpen: boolean }>()
// The last choice of who plays, until the server has it. One at a time too: the last click wins.
let pendingPlayers: { sceneId: string; playerIds: string[] | null } | null = null
let playersQueue: Promise<unknown> = Promise.resolve()
// NPCs the master has just opened or hidden, until the server has the choice. One at a time as well: an «open»
// that lands after a later «hide» would show the players a name they must not know.
const pendingReveals = new Map<string, { revealed: boolean }>()
const revealQueues = new Map<string, Promise<void>>()
// What the master shows to everyone in the place of the map: one thing at a time
export interface TableShowing {
  kind: 'photo' | 'handout'
  id: string
  at: string | null
}
// The last showing this participant has seen. Outlives the table, so that what they have closed does not open again
// when they come back from another section.
let checkedFirstPhoto: { profileId: ProfileId; sceneId: string } | null = null
let seenShowing: { profileId: ProfileId; showing: TableShowing | null } | null = null
let errorMessage = $state('')
let errorTimer: ReturnType<typeof setTimeout> | undefined

// Table reads show their error on the table as well
function createReloader<T>(
  read: () => Promise<T>,
  apply: (value: T) => void,
  keepAs: string | (() => string | null),
  onError?: () => void,
  // True: the failure is already on the screen
  isShown?: () => boolean,
): Reloader {
  return createStoreReloader(
    read,
    apply,
    (error) => {
      onError?.()
      // The strip under the header says it already
      if (isShown?.() || (auth.connectionError && toAppError(error).kind === 'network')) console.error(error)
      else showError(error, describeReadError(error))
    },
    typeof keepAs === 'string' ? () => `table:${keepAs}` : keepAs,
  )
}

const noop: Reloader = { reload: async () => {}, dispose: () => {} }
let reloaders = {
  scene: noop,
  npcs: noop,
  characters: noop,
  characterNotes: noop,
  npcNotes: noop,
  sceneNotes: noop,
  statChanges: noop,
  rolls: noop,
  hiddenRolls: noop,
  rollRequests: noop,
  readyScenes: noop,
}

function statKey(target: StatTarget, stat: StatKey) {
  return target.kind === 'character' ? `character:${target.profileId}:${stat}` : `npc:${target.npcId}:${stat}`
}

// A re-read that comes while a change is still on its way must not show the old set of NPCs
function withPendingNpcs(data: ActiveSceneData): ActiveSceneData {
  const ids = new Set(data.npcIdsOnTable)
  const ambushes = new Set(data.ambushNpcIds)
  for (const { sceneId, npcId, onTable, ambush } of pendingNpcs.values()) {
    if (sceneId !== data.scene.id) continue
    if (onTable) ids.add(npcId)
    else ids.delete(npcId)
    if (ambush) ambushes.add(npcId)
    else ambushes.delete(npcId)
  }
  return { ...data, npcIdsOnTable: [...ids], ambushNpcIds: [...ambushes] }
}

// The same for the map on the table and the access of maps
function withPendingMaps(data: ActiveSceneData): ActiveSceneData {
  const mapId = pendingMap?.sceneId === data.scene.id ? pendingMap.mapId : data.scene.selected_map_id
  return {
    ...data,
    scene: { ...data.scene, selected_map_id: mapId },
    maps: data.maps.map((map) => ({
      ...map,
      is_open_to_players: pendingMapAccess.get(map.id)?.isOpen ?? map.is_open_to_players,
    })),
  }
}

// The same for the players of the scene
function withPendingPlayers(data: ActiveSceneData): ActiveSceneData {
  if (pendingPlayers?.sceneId !== data.scene.id) return data
  return { ...data, scene: { ...data.scene, player_ids: pendingPlayers.playerIds } }
}

// A change skipped for a newer one is done only when the newer one is: waits until the queue has nothing more
async function lastResult(getQueue: () => Promise<boolean> | undefined): Promise<boolean> {
  let result = true
  let queue = getQueue()
  while (queue) {
    result = await queue
    const next = getQueue()
    if (next === queue) break
    queue = next
  }
  return result
}

function applyRolls(value: TableRoll[]) {
  // The re-read for one roll may bring the next one ahead of its event: anything new since then is fresh as well
  const known = new Set(rolls.map((roll) => roll.id))
  const announcedAt = value.filter((roll) => announcedRollIds.has(roll.id)).map((roll) => Date.parse(roll.created_at))
  const since = Math.min(...announcedAt)
  const fresh = value.filter((roll) => !known.has(roll.id) && Date.parse(roll.created_at) >= since && !hasDropped(roll))
  const arrived = fresh[0]
  for (const roll of fresh) holdRoll(roll.id)
  for (const roll of value) announcedRollIds.delete(roll.id)
  rolls = value
  rollsLoaded = true
  for (const roll of rollOutbox.confirm(new Set(value.map((item) => item.id)))) closeRequest(roll)
  // One die at a time: a roll that comes while another die is on the table only goes to the log
  if (arrived && !throwing && !arrivedRoll) arrivedRoll = arrived
}

function holdRoll(id: string) {
  heldRollIds = [...heldRollIds, id]
  setTimeout(() => releaseRoll(id), ROLL_FALL_MS)
}

function releaseRoll(id: string) {
  heldRollIds = heldRollIds.filter((item) => item !== id)
}

function hasDropped(roll: TableRoll): boolean {
  return droppedRollIds.has(roll.id) || rollOutbox.has(roll.id)
}

// The server has the roll: its die never falls here again, and its request is closed there too
function closeRequest({ id, requestId }: OutboxRoll) {
  droppedRollIds.add(id)
  rollRequests = rollRequests.filter((request) => request.id !== requestId)
}

function reloadRolls() {
  void reloaders.rolls.reload()
  void reloaders.rollRequests.reload()
}

rollOutbox.listen({
  onSent(saved, roll) {
    closeRequest(roll)
    addRoll(saved)
    reloadRolls()
  },
  onRefused(error, roll, waited) {
    // A roll that has waited may be long forgotten
    showError(error, waited ? `Сервер не принял бросок, который ждал отправки: d20 → ${roll.value}.` : undefined)
    reloadRolls()
  },
})

function announceRoll(id: unknown) {
  // In a background tab the animation stands still and the result would wait for it
  if (typeof id !== 'string' || document.hidden || rolls.some((roll) => roll.id === id)) return
  announcedRollIds.add(id)
}

function addRoll(roll: TableRoll) {
  announcedRollIds.delete(roll.id)
  rolls = [roll, ...rolls.filter((item) => item.id !== roll.id)].slice(0, ROLL_LOG_LIMIT)
}

function withPendingReveals(rows: TableNpc[]): TableNpc[] {
  return rows.map((npc) => ({ ...npc, revealed: pendingReveals.get(npc.id)?.revealed ?? npc.revealed }))
}

function highlightStat(stat: StatKey) {
  statHighlights[stat] = ++statHighlightCount
  clearTimeout(statHighlightTimers.get(stat))
  statHighlightTimers.set(
    stat,
    setTimeout(() => delete statHighlights[stat], STAT_HIGHLIGHT_MS),
  )
}

function clearStatHighlights() {
  for (const timer of statHighlightTimers.values()) clearTimeout(timer)
  statHighlightTimers.clear()
  statHighlights = {}
}

function describeError(error: unknown): string {
  const appError = toAppError(error)
  if (appError.kind === 'network') return 'Нет связи с сервером. Изменение не сохранилось, попробуй ещё раз.'
  if (appError.kind === 'forbidden') return 'Нет прав на это действие.'
  if (appError.kind === 'server' || appError.kind === 'not-found') return appError.message
  return 'Что-то пошло не так. Изменение не сохранилось.'
}

// Nothing the participant did has failed: after a pause the reloader reads again
function describeReadError(error: unknown): string {
  return toAppError(error).kind === 'network'
    ? 'Нет связи с сервером. Пробую ещё раз…'
    : 'Не удалось обновить данные стола. Пробую ещё раз…'
}

function showError(error: unknown, message = describeError(error)) {
  console.error(error)
  errorMessage = message
  clearTimeout(errorTimer)
  errorTimer = setTimeout(() => (errorMessage = ''), ERROR_VISIBLE_MS)
}

// Runs a write, shows its error and re-reads the affected data either way: success brings the server's
// version, failure rolls an optimistic change back.
function write(action: () => Promise<void>, ...affected: Reloader[]): Promise<boolean> {
  return writeAndSettle(action, () => {}, ...affected)
}

// settle drops the value shown while the write was on its way, also when the write is refused without a connection.
// Before the re-read, so that it shows the server's version
async function writeAndSettle(
  action: () => Promise<void>,
  settle: () => void,
  ...affected: Reloader[]
): Promise<boolean> {
  if (auth.connectionError) {
    showError(auth.connectionError, OFFLINE_ACTION)
    settle()
    for (const reloader of affected) void reloader.reload()
    return false
  }
  let ok = true
  try {
    await action()
  } catch (error) {
    showError(error)
    ok = false
  }
  settle()
  await Promise.all(affected.map((reloader) => reloader.reload()))
  return ok
}

async function queueMapChange(change: () => Promise<boolean>) {
  const queued = (mapQueue ?? Promise.resolve(true)).then(change)
  mapQueue = queued
  await queued
  if (mapQueue === queued) mapQueue = undefined
}

// A newer click keeps its own value
function settleMapAccess(mapId: string, access: { isOpen: boolean }) {
  if (pendingMapAccess.get(mapId) === access) pendingMapAccess.delete(mapId)
}

// The table and the smartphone view over it share one connection: the second to come joins, the last one to leave
// closes it. A joined view must not reset what the other one shows.
let connection: { profileId: ProfileId; views: number; close: () => void } | null = null

export function initGameTable(currentProfileId: ProfileId) {
  if (connection && connection.profileId !== currentProfileId) {
    connection.close()
    connection = null
  }
  if (connection) gameTable.refresh()
  else connection = { profileId: currentProfileId, views: 0, close: openGameTable(currentProfileId) }
  const current = connection
  current.views += 1
  return () => {
    current.views -= 1
    if (current.views || connection !== current) return
    connection = null
    current.close()
  }
}

function openGameTable(currentProfileId: ProfileId) {
  profileId = currentProfileId
  isMaster = currentProfileId === 'master'
  // The previous session in this tab may have been the master's: drop everything it read
  activeSceneId = null
  sceneData = null
  sceneLoaded = false
  sceneFailed = false
  npcs = []
  characters = []
  characterNotes = new Map()
  npcNotes = new Map()
  characterNotesLoaded = false
  npcNotesLoaded = false
  sceneNotes = null
  sceneNotesLoadFailed = false
  statChanges = []
  clearStatHighlights()
  let statChangesLoaded = false
  // Changes from before the table was opened: known, but too old to show
  const oldStatChanges = new Set<string>()
  rolls = []
  rollsLoaded = false
  hiddenRolls = []
  rollRequests = []
  arrivedRoll = null
  throwing = false
  announcedRollIds.clear()
  heldRollIds = []
  readyScenes = []
  readyScenesLoaded = false
  // statQueues stay: a write still on its way must finish before a new one to the same stat
  pendingStats = {}
  // pendingNpcs, pendingReveals and the pending maps stay too: a «hide» still waiting for its turn must reach the server
  errorMessage = ''

  reloaders = {
    scene: createReloader(
      async () => {
        const sceneId = activeSceneId
        return { sceneId, data: sceneId ? await loadActiveScene(supabase, sceneId, isMaster) : null }
      },
      ({ sceneId, data }) => {
        if (sceneId !== activeSceneId) return
        sceneData = data && withPendingPlayers(withPendingMaps(withPendingNpcs(data)))
        sceneLoaded = true
        sceneFailed = false
      },
      () => activeSceneId && `scene:${activeSceneId}`,
      () => {
        sceneFailed = activeSceneId !== null && sceneData === null
      },
      // The stage of the table says it
      () => sceneFailed,
    ),
    npcs: isMaster
      ? createReloader(
          () => listTableNpcs(supabase),
          (value) => (npcs = withPendingReveals(value)),
          'npcs',
        )
      : noop,
    characters: createReloader(
      () => listTableCharacters(supabase),
      (value) => {
        characters = value
      },
      'characters',
    ),
    characterNotes: createReloader(
      () => listCharacterNotes(supabase),
      (value) => {
        characterNotes = value
        characterNotesLoaded = true
      },
      'characterNotes',
    ),
    npcNotes: isMaster
      ? createReloader(
          () => listNpcNotes(supabase),
          (value) => {
            npcNotes = value
            npcNotesLoaded = true
          },
          'npcNotes',
        )
      : noop,
    sceneNotes: isMaster
      ? createReloader(
          async () => {
            const sceneId = activeSceneId
            return sceneId ? { sceneId, content: await getSceneNotes(supabase, sceneId) } : null
          },
          (value) => {
            sceneNotes = value
            sceneNotesLoadFailed = false
          },
          () => activeSceneId && `scene-notes:${activeSceneId}`,
          () => (sceneNotesLoadFailed = true),
        )
      : noop,
    statChanges: isMaster
      ? noop
      : createReloader(
          () => listRecentStatChanges(supabase),
          (value) => {
            if (!statChangesLoaded) {
              const oldest = Date.now() - OLD_STAT_CHANGE_MS
              for (const change of value) if (Date.parse(change.created_at) < oldest) oldStatChanges.add(change.id)
            }
            const known = new Set(statChanges.map((change) => change.id))
            const shown = value.filter((change) => !oldStatChanges.has(change.id))
            const fresh = new Set(shown.filter((change) => !known.has(change.id)).map((change) => change.stat))
            statChanges = shown
            // What happened before the table was opened is written under the stats, but not highlighted
            if (statChangesLoaded) fresh.forEach(highlightStat)
            statChangesLoaded = true
          },
          'statChanges',
        ),
    rolls: createReloader(() => listRecentRolls(supabase), applyRolls, 'rolls'),
    hiddenRolls: isMaster
      ? createReloader(
          () => listHiddenRolls(supabase),
          (value) => (hiddenRolls = value),
          'hiddenRolls',
        )
      : noop,
    rollRequests: createReloader(
      () => listRollRequests(supabase),
      (value) => (rollRequests = value),
      'rollRequests',
    ),
    readyScenes: isMaster
      ? createReloader(
          () => listReadyScenes(supabase),
          (value) => {
            readyScenes = value
            readyScenesLoaded = true
          },
          'readyScenes',
        )
      : noop,
  }
  const current = reloaders
  const reloadAll = () => gameTable.refresh()

  // Scene contents change in many tables; one re-read of the active scene covers them all.
  // The set of NPCs has no events of its own: it updates the scene. Titles of locations and maps come
  // with materials_refresh.
  const sceneTables = ['scenes', 'scene_photos', 'materials_refresh'] as const
  const onChange = (channel: RealtimeChannel, table: string, reload: () => void) =>
    channel.on('postgres_changes', { event: '*', schema: 'public', table }, reload)
  const closeChannel = openChannel(supabase, `questroom-game-table-${++channelCount}`, {
    listen: (channel) => {
      for (const table of sceneTables) {
        onChange(channel, table, () => {
          void current.scene.reload()
          // The ready-scene list is visible only while no scene is active; syncActiveScene reads it on scene end
          if (!activeSceneId) void current.readyScenes.reload()
        })
      }
      onChange(channel, 'npcs', () => void current.npcs.reload())
      onChange(channel, 'characters', () => void current.characters.reload())
      onChange(channel, 'character_notes', () => void current.characterNotes.reload())
      channel.on('postgres_changes', { event: '*', schema: 'public', table: 'rolls' }, (event) => {
        if (event.eventType === 'INSERT') announceRoll(event.new.id)
        void current.rolls.reload()
      })
      onChange(channel, 'roll_requests', () => void current.rollRequests.reload())
      if (isMaster) {
        onChange(channel, 'npc_notes', () => void current.npcNotes.reload())
        onChange(channel, 'scene_master_notes', () => void current.sceneNotes.reload())
      } else {
        channel.on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'stat_changes' }, () => {
          void current.statChanges.reload()
        })
      }
    },
    onStatus: (status) => {
      // Events missed while disconnected are lost: read everything again
      if (status === 'SUBSCRIBED') reloadAll()
    },
  })

  reloadAll()

  return () => {
    for (const reloader of Object.values(current)) reloader.dispose()
    clearTimeout(errorTimer)
    clearStatHighlights()
    closeChannel()
  }
}

// TableScreen passes table_state here: a new active scene, map or line means a fresh scene read
export function syncActiveScene(sceneId: string | null) {
  if (sceneId !== activeSceneId) {
    if (checkedFirstPhoto?.sceneId !== sceneId) checkedFirstPhoto = null
    activeSceneId = sceneId
    sceneData = null
    sceneLoaded = sceneId === null
    sceneFailed = false
    sceneNotes = null
    sceneNotesLoadFailed = false
    if (sceneId === null) void reloaders.readyScenes.reload()
  }
  void reloaders.scene.reload()
  void reloaders.sceneNotes.reload()
}

export const gameTable = {
  get activeScene() {
    return sceneData
  },
  get sceneLoaded() {
    return sceneLoaded
  },
  // The stage shows the loader: it is not known yet whether a scene is on the table, or its data has not come
  get isSceneLoading() {
    const id = tableState.activeSceneId
    return tableState.loading || (id !== null && sceneData?.scene.id !== id)
  },
  get isSceneFailed() {
    return tableState.failed || (sceneFailed && this.isSceneLoading)
  },
  retryScene() {
    if (tableState.failed) tableState.retry()
    sceneFailed = false
    void reloaders.scene.reload()
  },
  get npcs() {
    return npcs
  },
  // Who plays in the scene on the table, in the common order; without a scene everyone
  get players() {
    const ids = sceneData?.scene.player_ids
    return ids ? profiles.players.filter((player) => ids.includes(player.id)) : profiles.players
  },
  // Everyone's row of NPCs on the table: opened ones by name, then the unknown.
  // The unknown go by id, so that the master and the players see the same order and it gives no name away
  get sceneNpcs(): SceneNpc[] {
    if (!sceneData) return []
    const { npcIdsOnTable, ambushNpcIds, playerNpcs } = sceneData
    const rows = isMaster
      ? npcs
          .filter((npc) => npcIdsOnTable.includes(npc.id))
          .map((npc) => ({ ...npc, name: npc.name.trim() || npc.alias.trim(), ambush: ambushNpcIds.includes(npc.id) }))
      : [...playerNpcs]
    return rows.sort(
      (a, b) =>
        Number(b.revealed) - Number(a.revealed) ||
        (a.revealed ? a.name.localeCompare(b.name, 'ru', { sensitivity: 'base' }) : 0) ||
        a.id.localeCompare(b.id),
    )
  },
  get characters() {
    return characters
  },
  // Newest first; for the master together with their hidden rolls
  get rollLog() {
    return rollLog
  },
  get arrivedRoll() {
    return arrivedRoll
  },
  // The die of its roller is still in the air: the result is not shown yet
  isRollHeld(id: string) {
    return heldRollIds.includes(id)
  },
  releaseRoll,
  // Without the ones already answered here
  get rollRequests() {
    return rollRequests.filter((request) => !rollOutbox.hasRequest(request.id))
  },
  get statChanges() {
    return statChanges
  },
  get unseenStatChanges() {
    return statChanges.filter((change) => !seenStatChangeIds.includes(change.id))
  },
  markStatChangesSeen() {
    if (gameTable.unseenStatChanges.length) seenStatChangeIds = statChanges.map((change) => change.id)
  },
  isStatReasonClosed(changeId: string): boolean {
    return closedStatReasonIds.includes(changeId)
  },
  closeStatReason(changeId: string) {
    closedStatReasonIds.push(changeId)
  },
  // Set while the stat is highlighted; another number means another change
  statHighlight(stat: StatKey): number | undefined {
    return statHighlights[stat]
  },
  get rollsLoaded() {
    return rollsLoaded
  },
  get readyScenes() {
    return readyScenes
  },
  get readyScenesLoaded() {
    return readyScenesLoaded
  },
  get sceneNotes() {
    return sceneNotes
  },
  get sceneNotesLoadFailed() {
    return sceneNotesLoadFailed
  },
  get characterNotesLoaded() {
    return characterNotesLoaded
  },
  get npcNotesLoaded() {
    return npcNotesLoaded
  },
  get errorMessage() {
    return errorMessage
  },

  // Events do not reach a locked smartphone: read again when it wakes up
  refresh() {
    for (const reloader of Object.values(reloaders)) void reloader.reload()
  },

  characterNotes(id: string) {
    return characterNotes.get(id) ?? ''
  },
  npcNotes(id: string) {
    return npcNotes.get(id) ?? ''
  },

  // The optimistic value while a write is on its way, otherwise the server's
  statValue(target: StatTarget, stat: StatKey): number {
    const pending = pendingStats[statKey(target, stat)]
    if (pending !== undefined) return pending
    const row =
      target.kind === 'character'
        ? characters.find((character) => character.profile_id === target.profileId)
        : npcs.find((npc) => npc.id === target.npcId)
    return row ? row[stat] : 10
  },

  // reason: the master's words for the player, only for a player's card
  async setStat(target: StatTarget, stat: StatKey, value: number, reason = '') {
    const clamped = Math.min(10, Math.max(1, value))
    const key = statKey(target, stat)
    pendingStats[key] = clamped
    const affected = target.kind === 'character' ? reloaders.characters : reloaders.npcs
    // By place in the queue, not by value: a later click with the same value is still a different change
    const isLatest = () => statQueues.get(key) === queued
    const queued = (statQueues.get(key) ?? Promise.resolve()).then(async () => {
      // A newer click is already waiting: only the latest value needs to reach the server
      // No pending value: the table was reopened, and the waiting click is no longer shown
      if (!isLatest() || pendingStats[key] === undefined) return
      await write(async () => {
        // The saved value goes into the row at once: a newer re-read can supersede the one below, and the old
        // value would show until it arrives
        if (target.kind === 'character') {
          await setCharacterStat(supabase, target.profileId, stat, clamped, reason)
          characters = characters.map((row) =>
            row.profile_id === target.profileId ? { ...row, [stat]: clamped } : row,
          )
        } else {
          await setNpcStat(supabase, target.npcId, stat, clamped)
          npcs = npcs.map((row) => (row.id === target.npcId ? { ...row, [stat]: clamped } : row))
        }
      }, affected)
      // A newer click on the same stat owns the pending value now
      if (isLatest()) delete pendingStats[key]
    })
    statQueues.set(key, queued)
    await queued
    if (isLatest()) statQueues.delete(key)
  },

  async adjustPlayers(profileIds: string[], stat: StatKey, delta: 1 | -1, reason: string): Promise<boolean> {
    if (auth.connectionError) return write(async () => {})
    characters = characters.map((character) =>
      profileIds.includes(character.profile_id)
        ? { ...character, [stat]: Math.min(10, Math.max(1, character[stat] + delta)) }
        : character,
    )
    return write(() => adjustPlayerStat(supabase, profileIds, stat, delta, reason), reloaders.characters)
  },

  async saveCharacterNotes(id: string, content: string) {
    const keep = startKeeping()
    await saveCharacterNotes(supabase, id, content)
    characterNotes = new Map(characterNotes).set(id, content)
    keep('table:characterNotes', characterNotes)
  },

  async saveNpcNotes(id: string, content: string) {
    const keep = startKeeping()
    await saveNpcNotes(supabase, id, content)
    npcNotes = new Map(npcNotes).set(id, content)
    keep('table:npcNotes', npcNotes)
  },

  async saveSceneNotes(sceneId: string, content: string) {
    const keep = startKeeping()
    await saveSceneNotes(supabase, sceneId, content)
    if (sceneNotes?.sceneId === sceneId) sceneNotes = { sceneId, content }
    keep(`scene-notes:${sceneId}`, { sceneId, content })
  },

  // What the server has now: a note that has waited must not wipe out what another device has written meanwhile
  async readNotes(kind: 'character' | 'npc', id: string): Promise<string> {
    const notes = await (kind === 'npc' ? listNpcNotes(supabase) : listCharacterNotes(supabase))
    return notes.get(id) ?? ''
  },

  readSceneNotes(sceneId: string): Promise<string> {
    return getSceneNotes(supabase, sceneId)
  },

  async saveSceneLine(sceneId: string, text: string) {
    await saveSceneLine(supabase, sceneId, text)
  },

  reportError(error: unknown) {
    showError(error)
  },

  showMessage(message: string) {
    errorMessage = message
    clearTimeout(errorTimer)
    errorTimer = setTimeout(() => (errorMessage = ''), ERROR_VISIBLE_MS)
  },

  async startScene(sceneId: string): Promise<boolean> {
    const title = readyScenes.find((item) => item.scene.id === sceneId)?.scene.title ?? ''
    return write(async () => {
      await startTableScene(supabase, sceneId)
      // The loader at once, without waiting for the event
      tableState.expectScene(sceneId, title)
    }, reloaders.readyScenes)
  },

  async completeScene(): Promise<boolean> {
    return write(() => completeTableScene(supabase), reloaders.readyScenes)
  },

  // A map is chosen on the table to be seen: a closed one opens to players, in «Материалы» too
  async selectMap(mapId: string) {
    const data = sceneData
    if (!data) return
    const sceneId = data.scene.id
    const change = { sceneId, mapId }
    const access = { isOpen: true }
    pendingMap = change
    pendingMapAccess.set(mapId, access)
    sceneData = withPendingMaps(data)
    await queueMapChange(async () => {
      const settle = () => {
        if (pendingMap === change) pendingMap = null
        settleMapAccess(mapId, access)
      }
      // A newer click is already waiting
      if (pendingMap !== change) {
        settle()
        return true
      }
      return writeAndSettle(
        async () => {
          await selectSceneMap(supabase, sceneId, mapId)
          // Asked even for a map that looks open: that may be only a click the server has not seen.
          // Hidden again meanwhile, or no longer the chosen one, it does not open even for a moment.
          if (pendingMap === change && pendingMapAccess.get(mapId)?.isOpen !== false)
            await setLocationMapOpen(supabase, mapId, true)
        },
        settle,
        reloaders.scene,
      )
    })
  },

  // The same access as in «Материалы» and in the scene editor
  async setMapOpen(mapId: string, isOpen: boolean) {
    if (!sceneData) return
    const access = { isOpen }
    pendingMapAccess.set(mapId, access)
    sceneData = withPendingMaps(sceneData)
    await queueMapChange(() =>
      writeAndSettle(
        async () => {
          // «Hide» always goes to the server, «open» only while nothing newer hides the map
          if (!isOpen || pendingMapAccess.get(mapId)?.isOpen !== false)
            await setLocationMapOpen(supabase, mapId, isOpen)
        },
        () => settleMapAccess(mapId, access),
        reloaders.scene,
      ),
    )
  },

  // An added player sees the scene at once, a removed one loses it at once. null: everyone
  async setPlayers(playerIds: string[] | null) {
    if (!sceneData) return
    const sceneId = sceneData.scene.id
    const change = { sceneId, playerIds }
    pendingPlayers = change
    sceneData = withPendingPlayers(sceneData)
    playersQueue = playersQueue.then(async () => {
      // A newer click is already waiting
      if (pendingPlayers !== change) return
      await writeAndSettle(
        () => saveScenePlayers(supabase, sceneId, playerIds),
        () => {
          if (pendingPlayers === change) pendingPlayers = null
        },
        reloaders.scene,
      )
    })
    await playersQueue
  },

  // The master's own map switch and changes of this NPC made so far have reached the server; false if one has failed
  async whenTableSaved(npcId: string | null): Promise<boolean> {
    const key = `${sceneData?.scene.id}:${npcId}`
    const results = await Promise.all([lastResult(() => mapQueue), lastResult(() => npcQueues.get(key))])
    return !results.includes(false)
  },

  // With ambush the players do not see the NPC (docs/map.md). For an NPC already on the table it changes only that.
  // Resolves to false if the change was not saved
  async setNpcOnTable(npcId: string, onTable: boolean, ambush = false): Promise<boolean> {
    const data = sceneData
    if (!data) return false
    const sceneId = data.scene.id
    const key = `${sceneId}:${npcId}`
    // Compared by identity: a later click with the same value is still a different change
    const change = { sceneId, npcId, onTable, ambush: onTable && ambush }
    pendingNpcs.set(key, change)
    sceneData = withPendingNpcs(data)
    const queued = (npcQueues.get(key) ?? Promise.resolve(true)).then(async () => {
      // A newer click is already waiting: only the latest choice needs to reach the server
      if (pendingNpcs.get(key) !== change) return true
      return writeAndSettle(
        async () => {
          if (!onTable) await removeSceneNpc(supabase, sceneId, npcId)
          else {
            // Hiding also adds the NPC, in one transaction: players never see it in between
            await setSceneNpcAmbush(supabase, sceneId, npcId, ambush)
            if (!ambush) await addSceneNpc(supabase, sceneId, npcId)
          }
        },
        // A newer click keeps its own value
        () => {
          if (pendingNpcs.get(key) === change) pendingNpcs.delete(key)
        },
        reloaders.scene,
      )
    })
    npcQueues.set(key, queued)
    const saved = await queued
    if (npcQueues.get(key) === queued) npcQueues.delete(key)
    return saved
  },

  async setPhotoHidden(photoId: string, hidden: boolean) {
    const data = sceneData
    const photo = data?.photos.find((item) => item.id === photoId)
    if (!data || !photo) return
    sceneData = {
      ...data,
      photos: data.photos.map((item) => (item.id === photoId ? { ...item, hidden } : item)),
    }
    await write(
      () =>
        photo.source === 'location'
          ? setLocationPhotoOpen(supabase, photoId, !hidden)
          : setScenePhotoHidden(supabase, photoId, hidden),
      reloaders.scene,
    )
  },

  async setNpcRevealed(npcId: string, revealed: boolean) {
    // Compared by identity, as in setNpcOnTable
    const change = { revealed }
    pendingReveals.set(npcId, change)
    npcs = withPendingReveals(npcs)
    const queued = (revealQueues.get(npcId) ?? Promise.resolve()).then(async () => {
      // A newer click is already waiting: only the latest choice needs to reach the server
      if (pendingReveals.get(npcId) !== change) return
      await writeAndSettle(
        () => setNpcRevealed(supabase, npcId, revealed),
        // A newer click keeps its own value
        () => {
          if (pendingReveals.get(npcId) === change) pendingReveals.delete(npcId)
        },
        reloaders.npcs,
      )
    })
    revealQueues.set(npcId, queued)
    await queued
    if (revealQueues.get(npcId) === queued) revealQueues.delete(npcId)
  },

  // Consume the initial view even for an empty strip. Later uploads may explicitly opt out of showing.
  checkFirstPhoto(sceneId: string): boolean {
    if (!profileId || (checkedFirstPhoto?.profileId === profileId && checkedFirstPhoto.sceneId === sceneId))
      return false
    checkedFirstPhoto = { profileId, sceneId }
    return true
  },

  // Tells whether the showing has started or ended since this participant last saw the table.
  // Returns the previous showing, or null when nothing has changed.
  noteShowing(showing: TableShowing | null): { previous: TableShowing | null } | null {
    if (!profileId) return null
    const previous = seenShowing?.profileId === profileId ? seenShowing.showing : null
    if (showing?.id === previous?.id && showing?.at === previous?.at) return null
    seenShowing = { profileId, showing }
    return { previous }
  },

  async showHandout(handoutId: string | null): Promise<boolean> {
    return write(() => showHandoutOnTable(supabase, handoutId), reloaders.scene)
  },

  async showPhoto(photoId: string | null): Promise<boolean> {
    const photo = sceneData?.photos.find((item) => item.id === photoId)
    return write(
      () => (photo?.source === 'location' ? showLocationPhoto(supabase, photo.id) : showScenePhoto(supabase, photoId)),
      reloaders.scene,
    )
  },

  // Only uploads from the table grant immediate access to location photos. A new one is closed to players.
  async addPhoto(file: File, { source, sceneId, locationId }: PhotoTarget, show: PhotoShow): Promise<boolean> {
    const photos = (sceneData?.photos ?? []).filter((photo) => photo.source === source)
    return write(async () => {
      if (source === 'location') {
        const photo = await addLocationPhoto(supabase, locationId, file, photos)
        if (show === 'open' && activeSceneId === sceneId) await showLocationPhoto(supabase, photo.id)
        else if (show !== 'hidden') await setLocationPhotoOpen(supabase, photo.id, true)
      } else {
        const id = await createScenePhoto(supabase, sceneId, file, photos, show === 'hidden')
        if (show === 'open' && activeSceneId === sceneId) await showScenePhoto(supabase, id)
      }
    }, reloaders.scene)
  },

  // From this scene to its location: it will be in the other scenes there as well
  async movePhotoToLocation(photoId: string): Promise<boolean> {
    const data = sceneData
    const photo = data?.photos.find((item) => item.id === photoId)
    if (!data || photo?.source !== 'scene') return false
    return write(async () => {
      await moveScenePhotoToLocation(supabase, photo, data.scene.location_id)
    }, reloaders.scene)
  },

  // The own die takes the table from somebody else's
  startThrow() {
    throwing = true
    arrivedRoll = null
  },

  endThrow() {
    throwing = false
  },

  dismissArrivedRoll() {
    arrivedRoll = null
  },

  // Resolves to false if the roll does not count. Without a connection it counts and waits in the browser.
  async recordRoll(value: number, label: RollLabel | null, requestId: string | null) {
    const roll = {
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      value,
      label,
      requestId,
      // From table_state, which every section keeps up to date: the smartphone view reads no scene.
      // A request keeps its own: the player may have been taken out of that scene by now
      sceneId:
        rollRequests.find((request) => request.id === requestId)?.scene_id ??
        (tableState.loaded ? tableState.activeSceneId : undefined),
    }
    return (await rollOutbox.add(roll)) !== 'refused'
  },

  async recordHiddenRoll(value: number, label: RollLabel | null) {
    const ok = await write(async () => {
      const roll = await createHiddenRoll(supabase, value, label)
      // A re-read may have brought it before this answer
      hiddenRolls = [roll, ...hiddenRolls.filter((item) => item.id !== roll.id)]
    })
    void reloaders.hiddenRolls.reload()
    return ok
  },

  async revealRoll(id: string) {
    // The master has already seen this die fall
    droppedRollIds.add(id)
    await write(async () => addRoll(await revealHiddenRoll(supabase, id)), reloaders.hiddenRolls, reloaders.rolls)
  },

  async requestRolls(profileIds: string[], label: RollLabel): Promise<boolean> {
    return write(() => requestRolls(supabase, profileIds, label), reloaders.rollRequests)
  },

  async cancelRollRequests(ids: string[]) {
    rollRequests = rollRequests.filter((request) => !ids.includes(request.id))
    await write(() => cancelRollRequests(supabase, ids), reloaders.rollRequests)
  },
}
