// «Находки» for the whole site: the list, what is new for the player and what is open over the section
// (docs/finds.md). App starts it in every inner section, as the phone.
import { untrack } from 'svelte'
import { SvelteSet } from 'svelte/reactivity'
import {
  getTableHandout,
  listHandouts,
  markHandoutSeen,
  type Handout,
  type TableHandout,
} from '../repositories/handouts.ts'
import type { ProfileId } from '../repositories/profiles.ts'
import { supabase } from '../supabase/client.ts'
import { MaterialsFeed } from './materials-feed.svelte.ts'
import { isViewingAsPlayer } from '../view-as/view-as.ts'

interface HandoutsData {
  handouts: Handout[]
  // Master only
  table: TableHandout | null
}

let isMaster = $state(false)
let feed = $state.raw<MaterialsFeed<HandoutsData> | null>(null)
// Receipts of the player: a handout given once more is news again
export const receiptKeyOf = (handout: Handout) => `${handout.id} ${handout.news?.at ?? handout.receivedAt}`
let isPageVisible = $state(document.visibilityState === 'visible')
// Opened here; the server may not know yet
const seenKeys = new SvelteSet<string>()
const dismissedKeys = new SvelteSet<string>()
// What is open over the section: a list (the new ones as they were at the opening, or the things of a player) and
// a handout from it, or a single handout without a list
interface Viewer {
  list: { ids: string[] } | { owner: ProfileId } | null
  id: string | null
}
let viewer = $state.raw<Viewer | null>(null)
let materialsTabRequested = false

const all = $derived(feed?.data?.handouts ?? null)
const fresh = $derived(
  (isMaster ? [] : (all ?? []))
    .filter((item) => item.news && !seenKeys.has(receiptKeyOf(item)))
    .sort((a, b) => b.news!.at.localeCompare(a.news!.at)),
)

export function initHandouts(profileId: ProfileId) {
  isMaster = profileId === 'master'
  seenKeys.clear()
  dismissedKeys.clear()
  viewer = null
  const current = new MaterialsFeed<HandoutsData>(
    async () => {
      const [handouts, table] = await Promise.all([
        listHandouts(supabase, profileId),
        profileId === 'master' ? getTableHandout(supabase) : null,
      ])
      return { handouts, table }
    },
    'handouts',
    // The master sees in «Материалы» whether there is a scene and what it shows
    profileId === 'master' ? ['scenes'] : [],
  )
  feed = current
  const stop = current.start()
  const handleVisibility = () => {
    isPageVisible = document.visibilityState === 'visible'
    // Events do not reach a page that has been asleep
    if (isPageVisible) void current.reload()
  }
  isPageVisible = document.visibilityState === 'visible'
  document.addEventListener('visibilitychange', handleVisibility)
  return () => {
    document.removeEventListener('visibilitychange', handleVisibility)
    stop()
    if (feed === current) feed = null
    viewer = null
  }
}

export const handouts = {
  // null until the first read
  get data() {
    return all
  },
  get failed() {
    return feed?.failed ?? false
  },
  get table() {
    return feed?.data?.table ?? null
  },
  reload: async () => {
    await feed?.reload()
  },
  retry: () => feed?.retry(),

  find: (id: string | null | undefined) => all?.find((handout) => handout.id === id),

  // The player has not opened these yet; the recently received first
  get fresh() {
    return fresh
  },
  get isNotificationHidden() {
    return fresh.every((handout) => dismissedKeys.has(receiptKeyOf(handout)))
  },
  hideNotification() {
    for (const handout of fresh) dismissedKeys.add(receiptKeyOf(handout))
  },

  // The player has it before their eyes. Called from an effect: in a tab behind the others it waits for the return.
  markSeen(handout: Handout) {
    if (!isPageVisible || isViewingAsPlayer) return
    const key = receiptKeyOf(handout)
    // Untracked: a failed save makes it new again and must not repeat itself at once
    if (untrack(() => isMaster || !handout.isUnseen || seenKeys.has(key))) return
    seenKeys.add(key)
    markHandoutSeen(supabase, handout.id).then(handouts.reload, (error) => {
      // New again; the next opening repeats it
      console.error(error)
      seenKeys.delete(key)
    })
  },

  get viewer() {
    return viewer
  },
  openFresh() {
    if (fresh.length)
      viewer =
        fresh.length === 1 ? { list: null, id: fresh[0].id } : { list: { ids: fresh.map(({ id }) => id) }, id: null }
  },
  // «Вещи» of a player
  openThings(owner: ProfileId) {
    viewer = { list: { owner }, id: null }
  },
  openFromList(id: string) {
    if (viewer) viewer = { ...viewer, id }
  },
  // From a handout to the list it was opened from, otherwise out
  back() {
    viewer = viewer?.list && viewer.id ? { ...viewer, id: null } : null
  },
  closeViewer() {
    viewer = null
  },

  // The next «Материалы» opens on «Находки»
  requestMaterialsTab() {
    materialsTabRequested = true
  },
  takeMaterialsTabRequest() {
    const requested = materialsTabRequested
    materialsTabRequested = false
    return requested
  },
}
