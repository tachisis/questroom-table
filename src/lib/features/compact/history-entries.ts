// The system «Back» leaves a conversation or a handout for the list, not the site: while something is open over the
// tabs of the smartphone view, every step of it has an entry of its own in the browser history (docs/smartphone.md).
// One for the page: the entries outlive the view when the window changes its size, and a reload of the page.
export interface CompactHistoryView {
  // How many steps lie over the tabs: a conversation is one, a handout with its picture enlarged is two
  depth: () => number
  // Closes the topmost step
  leaveStep: () => void
}

let view: CompactHistoryView | null = null
// history.go() is not immediate: until its event comes, nothing else may touch the history
let removing = false

const entryDepth = (): number => window.history.state?.compactDepth ?? 0

// Brings the history in line with what is on the screen
export function syncCompactHistory() {
  if (removing) return
  const depth = view?.depth() ?? 0
  const extra = entryDepth() - depth
  if (extra > 0) {
    removing = true
    window.history.go(-extra)
    return
  }
  for (let step = entryDepth() + 1; step <= depth; step += 1) window.history.pushState({ compactDepth: step }, '')
}

function handleHistoryStep() {
  const pressedByUser = !removing
  removing = false
  if (pressedByUser && view) for (let depth = view.depth(); depth > entryDepth(); depth -= 1) view.leaveStep()
  // Also takes the user back from an entry whose step is closed: «Forward» finds nothing there
  syncCompactHistory()
}

// The view calls it when it opens; the result is called when it closes
export function openCompactHistory(current: CompactHistoryView) {
  view = current
  window.addEventListener('popstate', handleHistoryStep)
  // After a reload inside a conversation the entry is there and the conversation is not
  syncCompactHistory()
  return () => {
    if (view !== current) return
    view = null
    syncCompactHistory()
  }
}
