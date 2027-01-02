import type { ProfileId } from '../repositories/profiles.ts'
import { getPreviewedTableState, getTableState, type TableState } from '../repositories/table-state.ts'
import { supabase } from '../supabase/client.ts'
import { openChannel } from '../supabase/realtime.ts'
import { forgetScene } from './last-read.ts'
import { previewedSceneId } from '../view-as/view-as.ts'

let state = $state<TableState | null>(null)
let reader: ProfileId | null = null
let readVersion = 0
let retryTimer: ReturnType<typeof setTimeout> | undefined
let failed = $state(false)
// A scene this page has just started: until the table is read again, «waiting» would not be true
let isAwaitingScene = $state(false)
let startedScene = $state<{ id: string; title: string } | null>(null)

// ponytail: fixed delay, no backoff; one row read every 5 s while the server is down is cheap
const RETRY_DELAY_MS = 5000

const EMPTY_TABLE: TableState = {
  active_scene_id: null,
  active_map_id: null,
  scene_line_text: '',
  updated_at: new Date(0).toISOString(),
}

async function reloadTableState() {
  clearTimeout(retryTimer)
  const currentRead = ++readVersion
  try {
    const row = await (previewedSceneId ? getPreviewedTableState(supabase, previewedSceneId) : getTableState(supabase))
    if (currentRead !== readVersion) return
    failed = false
    isAwaitingScene = false
    if (!row && state?.active_scene_id) forgetScene(state.active_scene_id)
    const nextState = row ?? { ...EMPTY_TABLE, updated_at: state?.updated_at ?? EMPTY_TABLE.updated_at }
    if (state && Date.parse(nextState.updated_at) < Date.parse(state.updated_at)) return
    // materials_refresh comes with every change of materials: the same table must not look like a new one
    if (state?.updated_at === nextState.updated_at && state.active_scene_id === nextState.active_scene_id) return
    state = nextState
  } catch (error) {
    if (currentRead !== readVersion) return
    console.error(error)
    failed = true
    // Without a retry a failed read keeps the table stale until the next event or reconnect
    retryTimer = setTimeout(() => void reloadTableState(), RETRY_DELAY_MS)
  }
}

// Runs in every section, not only on the table: a player taken out of the scene forgets it wherever they are, and a
// roll from a smartphone knows its scene
export function initTableState(profileId: ProfileId) {
  if (reader !== profileId) {
    state = null
    failed = false
    isAwaitingScene = false
    startedScene = null
  }
  reader = profileId
  const closeChannel = openChannel(supabase, 'questroom-table-state', {
    listen: (channel) => {
      // The row itself says nothing to a player who has just been taken out of the scene: they may not read it any more
      // A scene that has not started changes nothing of table_state
      const tables = previewedSceneId ? ['scenes'] : ['table_state', 'materials_refresh']
      for (const table of tables) {
        channel.on('postgres_changes', { event: '*', schema: 'public', table }, () => void reloadTableState())
      }
    },
    onStatus: (status) => {
      if (status === 'SUBSCRIBED') void reloadTableState()
    },
  })

  void reloadTableState()

  return () => {
    readVersion += 1
    clearTimeout(retryTimer)
    closeChannel()
  }
}

export const tableState = {
  refresh: () => void reloadTableState(),
  expectScene(id: string, title: string) {
    startedScene = { id, title }
    isAwaitingScene = true
    failed = false
    void reloadTableState()
  },
  // «Повторить»: the loader comes back while the table is read again
  retry() {
    failed = false
    void reloadTableState()
  },
  get loaded() {
    return state !== null
  },
  // Not known yet whether a scene is on the table
  get loading() {
    return state === null || isAwaitingScene
  },
  get failed() {
    return failed && (state === null || isAwaitingScene)
  },
  // The title of a scene started here, known before the scene is read
  titleOf(sceneId: string): string | undefined {
    return startedScene?.id === sceneId ? startedScene.title : undefined
  },
  get activeSceneId() {
    return state?.active_scene_id ?? null
  },
  get activeMapId() {
    return state?.active_map_id ?? null
  },
  get sceneLineText() {
    return state?.scene_line_text ?? ''
  },
}
