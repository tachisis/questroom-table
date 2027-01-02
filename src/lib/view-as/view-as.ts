// «Глазами игрока»: a tab of the master that shows the site as one player sees it (docs/view-as-player.md).
// The address names the player, and it never changes while the page is open: another player is another page load,
// so nothing read for the previous one can stay.
import type { ProfileId } from '../repositories/profiles.ts'

const PARAM = 'view-as'
// As the database checks the ids, and nothing else may go into a header
const PLAYER_ID = /^[a-z][a-z0-9_]{0,31}$/

function readViewedPlayer(): ProfileId | null {
  const id = new URLSearchParams(window.location.search).get(PARAM)
  return id && id !== 'master' && PLAYER_ID.test(id) ? id : null
}

// null: the ordinary site
export const viewedPlayerId = readViewedPlayer()
export const isViewingAsPlayer = viewedPlayerId !== null

// Why the tab shows a notice instead of the site: the player is not in the game, or the database does not know the
// header and would answer the master with everything
export type ViewProblem = 'no-player' | 'not-applied'

// Realtime knows only who has signed in, and the master gets a signal of every change
export const signalRecipient = (profileId: ProfileId): ProfileId => (isViewingAsPlayer ? 'master' : profileId)

function addressOf(id: ProfileId | null): string {
  const url = new URL(window.location.href)
  if (id) url.searchParams.set(PARAM, id)
  else url.searchParams.delete(PARAM)
  return url.href
}

// Opens on the table, whatever section the master is in
export function openViewAs(id: ProfileId) {
  const url = new URL(addressOf(id))
  url.hash = '#/table'
  window.open(url.href, '_blank')
}

// The same section, as another player sees it
export function switchViewAs(id: ProfileId) {
  window.location.replace(addressOf(id))
}

// The tab becomes the ordinary site of whoever is signed in
export function leaveViewAs() {
  window.location.replace(addressOf(null))
}

// The browser closes only a tab that the site has opened itself
export function closeViewAs() {
  window.close()
  if (!window.closed) leaveViewAs()
}

// What goes to the server from this tab. PostgREST answers as the player and refuses to write; Storage and the Edge
// Functions do not know the header, so nothing but reading files goes there at all
const HEADER = 'x-view-as'

export function toViewingRequest(url: RequestInfo | URL, init: RequestInit): RequestInit {
  if (!viewedPlayerId) return init
  const { pathname } = new URL(url instanceof Request ? url.url : url)
  const method = (init.method ?? 'GET').toUpperCase()
  if (pathname.startsWith('/rest/')) {
    const headers = new Headers(init.headers)
    headers.set(HEADER, viewedPlayerId)
    return { ...init, headers }
  }
  if (!pathname.startsWith('/auth/') && method !== 'GET' && method !== 'HEAD')
    throw new DOMException('The tab «Глазами игрока» only reads', 'NotAllowedError')
  return init
}
