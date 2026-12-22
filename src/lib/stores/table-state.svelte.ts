import { getTableState, type TableState } from '../repositories/table-state.ts'
import { supabase } from '../supabase/client.ts'

let state = $state<TableState | null>(null)
let readVersion = 0
let retryTimer: ReturnType<typeof setTimeout> | undefined

// ponytail: fixed delay, no backoff; one row read every 5 s while the server is down is cheap
const RETRY_DELAY_MS = 5000

async function reloadTableState() {
  clearTimeout(retryTimer)
  const currentRead = ++readVersion
  try {
    const nextState = await getTableState(supabase)
    if (currentRead !== readVersion) return
    if (state && Date.parse(nextState.updated_at) < Date.parse(state.updated_at)) return
    state = nextState
  } catch (error) {
    if (currentRead !== readVersion) return
    console.error(error)
    // Without a retry a failed read keeps the table stale until the next event or reconnect
    retryTimer = setTimeout(() => void reloadTableState(), RETRY_DELAY_MS)
  }
}

export function initTableState() {
  const channel = supabase
    .channel('questroom-table-state')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'table_state' }, () => void reloadTableState())
  // A channel joined before the socket has the session token is a guest's: it stays silent for good
  let stopped = false
  const subscribe = () => {
    if (stopped) return
    channel.subscribe((status) => {
      if (status === 'SUBSCRIBED') void reloadTableState()
    })
  }
  supabase.realtime.setAuth().then(subscribe, subscribe)

  void reloadTableState()

  return () => {
    stopped = true
    readVersion += 1
    clearTimeout(retryTimer)
    void supabase.removeChannel(channel)
  }
}

export const tableState = {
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
