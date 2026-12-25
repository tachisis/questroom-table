// The bottom bar of the smartphone view is shown both by its own screen and by the sections that open over
// the tabs («Персонажи», «Материалы»), so what it shows lives here. Rules: docs/smartphone.md
import { untrack } from 'svelte'
import { openCompactHistory, syncCompactHistory } from './history-entries.ts'

// The master's bar has the two sections instead of stats, handouts and the roll
export type CompactTab = 'messages' | 'stats' | 'handouts' | 'roll' | 'characters' | 'materials' | 'more'

let tab = $state<CompactTab>('messages')
// Something is open over the tabs: a conversation, a handout, a dossier. The bar is hidden then
let stepOpen = $state(false)

export const compactNav = {
  get tab() {
    return tab
  },
  set tab(next: CompactTab) {
    tab = next
  },
  get stepOpen() {
    return stepOpen
  },
  // Another participant starts from the first tab
  reset() {
    tab = 'messages'
  },
}

// For a component on the screen of a smartphone: while `depth` is above zero the bar is hidden, and the
// system «Back» calls `leaveStep` instead of leaving the site. Call it while the component initialises.
export function useCompactSteps(enabled: () => boolean, depth: () => number, leaveStep: () => void) {
  $effect(() => {
    if (!enabled()) return
    const close = untrack(() => openCompactHistory({ depth, leaveStep }))
    return () => {
      stepOpen = false
      close()
    }
  })
  $effect(() => {
    if (!enabled()) return
    stepOpen = depth() > 0
    untrack(syncCompactHistory)
  })
}
