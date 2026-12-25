// Section addresses after `#`: GitHub Pages serves index.html only at the root. Rules: docs/layout.md
export type Route = 'table' | 'materials' | 'characters' | 'scene-editor' | 'players' | 'about'

const DEFAULT_ROUTE: Route = 'table'
// masterOnly: a player on such an address is sent to the table (the data is closed by RLS anyway)
const ROUTES: Record<string, { route: Route; masterOnly: boolean }> = {
  '/materials': { route: 'materials', masterOnly: false },
  '/characters': { route: 'characters', masterOnly: false },
  '/table': { route: 'table', masterOnly: false },
  '/scene-editor': { route: 'scene-editor', masterOnly: true },
  '/players': { route: 'players', masterOnly: true },
  // Open without a session, in a tab of its own
  '/about': { route: 'about', masterOnly: false },
}

type MasterAccessCheck = () => boolean | null
type BeforeLeaveGuard = (proceed: () => void) => boolean

let route = $state<Route>(DEFAULT_ROUTE)
let masterOnly = $state(false)
let canAccessMasterOnly: MasterAccessCheck | null = null
let beforeLeaveGuard: BeforeLeaveGuard | null = null
// Position of the current entry in session history: a blocked Back/Forward is undone with history.go(-delta).
// From the Navigation API, which is right for every entry, including ones from an earlier page load.
// ponytail: without the Navigation API, Back/Forward leave without the prompt; links and logout still ask
let entryIndex: number | null = null
let skipGuardOnce = false
// The step back of a blocked navigation takes a moment. A navigation allowed before it has landed waits for it:
// history.go(delta) would count from the wrong entry
let isSteppingBack = false
let afterStepBack: (() => void) | null = null

function readEntryIndex(): number | null {
  return window.navigation?.currentEntry?.index ?? null
}

function applyRoute(nextRoute: Route) {
  route = nextRoute
  masterOnly = ROUTES[`/${nextRoute}`].masterOnly
}

function setHash(nextRoute: Route, mode: 'push' | 'replace') {
  const url = `${window.location.pathname}${window.location.search}#/${nextRoute}`
  if (mode === 'push') window.history.pushState(null, '', url)
  else window.history.replaceState(null, '', url)
  entryIndex = readEntryIndex()
  forgetStepBack()
  applyRoute(nextRoute)
}

function forgetStepBack() {
  isSteppingBack = false
  afterStepBack = null
}

function isBlockedByRole(nextRoute: Route): boolean {
  return ROUTES[`/${nextRoute}`].masterOnly && canAccessMasterOnly?.() === false
}

// Empty or unknown address → the table, without a new history entry
function readRoute() {
  const nextIndex = readEntryIndex()
  const delta = nextIndex !== null && entryIndex !== null ? nextIndex - entryIndex : 0
  const matched = ROUTES[window.location.hash.slice(1)]
  if (!matched || isBlockedByRole(matched.route)) {
    setHash(DEFAULT_ROUTE, 'replace')
    return
  }
  const skipGuard = skipGuardOnce
  skipGuardOnce = false
  if (!skipGuard && delta !== 0 && matched.route !== route && beforeLeaveGuard) {
    const repeatNavigation = () => {
      skipGuardOnce = true
      window.history.go(delta)
    }
    const allowed = beforeLeaveGuard(() => {
      if (isSteppingBack) afterStepBack = repeatNavigation
      else repeatNavigation()
    })
    if (!allowed) {
      // Step back to the current entry while the unsaved-changes prompt is open; history stays as it was
      isSteppingBack = true
      afterStepBack = null
      window.history.go(-delta)
      return
    }
  }
  entryIndex = nextIndex
  const allowedNavigation = afterStepBack
  forgetStepBack()
  applyRoute(matched.route)
  allowedNavigation?.()
}

export function initRouter(options?: { canAccessMasterOnly?: MasterAccessCheck }) {
  canAccessMasterOnly = options?.canAccessMasterOnly ?? null
  entryIndex = readEntryIndex()
  readRoute()
  window.addEventListener('hashchange', readRoute)
  return () => {
    window.removeEventListener('hashchange', readRoute)
    canAccessMasterOnly = null
    beforeLeaveGuard = null
  }
}

export function setBeforeLeaveGuard(guard: BeforeLeaveGuard | null) {
  beforeLeaveGuard = guard
}

// For a window over a section: it is asked first, then the section under it. Returns the cleanup.
export function addBeforeLeaveGuard(guard: BeforeLeaveGuard): () => void {
  const below = beforeLeaveGuard
  const combined: BeforeLeaveGuard = (proceed) => {
    const proceedBelow = () => {
      if (!below || below(proceed)) proceed()
    }
    return guard(proceedBelow) && (!below || below(proceed))
  }
  beforeLeaveGuard = combined
  return () => {
    if (beforeLeaveGuard === combined) beforeLeaveGuard = below
  }
}

export function navigateTo(nextRoute: Route) {
  if (isBlockedByRole(nextRoute)) {
    replaceRoute(DEFAULT_ROUTE)
    return
  }
  if (window.location.hash === `#/${nextRoute}`) {
    applyRoute(nextRoute)
    return
  }
  if (nextRoute !== route) confirmLeave(() => setHash(nextRoute, 'push'))
  else setHash(nextRoute, 'push')
}

// Runs `proceed` now, or after the current screen's unsaved-changes prompt is answered (logout goes through here)
export function confirmLeave(proceed: () => void) {
  if (beforeLeaveGuard && !beforeLeaveGuard(proceed)) return
  proceed()
}

// Redirects: Back must not return to the address the participant was sent away from
export function replaceRoute(nextRoute: Route) {
  setHash(isBlockedByRole(nextRoute) ? DEFAULT_ROUTE : nextRoute, 'replace')
}

export const router = {
  navigateTo,
  replaceRoute,
  confirmLeave,
  setBeforeLeaveGuard,
  addBeforeLeaveGuard,
  get route() {
    return route
  },
  get masterOnly() {
    return masterOnly
  },
}
