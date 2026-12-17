// Section addresses after `#`: GitHub Pages serves index.html only at the root. Rules: docs/layout.md
export type Route = 'table'

const DEFAULT_ROUTE: Route = 'table'
// masterOnly: a player on such an address is sent to the table (the data is closed by RLS anyway)
const ROUTES: Record<string, { route: Route; masterOnly: boolean }> = {
  '/table': { route: 'table', masterOnly: false },
}

let route = $state<Route>(DEFAULT_ROUTE)
let masterOnly = $state(false)

function applyRoute(nextRoute: Route) {
  route = nextRoute
  masterOnly = ROUTES[`/${nextRoute}`].masterOnly
}

function setHash(nextRoute: Route, mode: 'push' | 'replace') {
  const url = `${window.location.pathname}${window.location.search}#/${nextRoute}`
  if (mode === 'push') window.history.pushState(null, '', url)
  else window.history.replaceState(null, '', url)
  applyRoute(nextRoute)
}

// Empty or unknown address → the table, without a new history entry
function readRoute() {
  const matched = ROUTES[window.location.hash.slice(1)]
  if (matched) applyRoute(matched.route)
  else setHash(DEFAULT_ROUTE, 'replace')
}

export function initRouter() {
  readRoute()
  window.addEventListener('hashchange', readRoute)
  return () => window.removeEventListener('hashchange', readRoute)
}

export function navigateTo(nextRoute: Route) {
  if (window.location.hash === `#/${nextRoute}`) applyRoute(nextRoute)
  else setHash(nextRoute, 'push')
}

// Redirects: Back must not return to the address the participant was sent away from
export function replaceRoute(nextRoute: Route) {
  setHash(nextRoute, 'replace')
}

export const router = {
  navigateTo,
  replaceRoute,
  get route() {
    return route
  },
  get masterOnly() {
    return masterOnly
  },
}
