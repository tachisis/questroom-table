// The system «Back» leaves a conversation for the list, not the site: while a conversation is open in the smartphone
// view, it has an entry of its own in the browser history (docs/smartphone.md). One for the page: the entry outlives
// the view when the window changes its size, and a reload of the page.
export interface ChatHistoryView {
  isChatOpen: () => boolean
  leaveChat: () => void
}

let view: ChatHistoryView | null = null
// history.back() is not immediate: until its event comes, nothing else may touch the history
let removing = false

const hasEntry = () => window.history.state?.compactChat === true

// Brings the history in line with what is on the screen
export function syncChatHistory() {
  if (removing) return
  const open = view?.isChatOpen() ?? false
  if (open === hasEntry()) return
  if (open) window.history.pushState({ compactChat: true }, '')
  else {
    removing = true
    window.history.back()
  }
}

function handleHistoryStep() {
  const pressedByUser = !removing
  removing = false
  if (pressedByUser && !hasEntry() && view?.isChatOpen()) view.leaveChat()
  // Also takes the user back from an entry whose conversation is closed: «Forward» finds nothing there
  syncChatHistory()
}

// The view calls it when it opens; the result is called when it closes
export function openChatHistory(current: ChatHistoryView) {
  view = current
  window.addEventListener('popstate', handleHistoryStep)
  // After a reload inside a conversation the entry is there and the conversation is not
  syncChatHistory()
  return () => {
    if (view !== current) return
    view = null
    syncChatHistory()
  }
}
