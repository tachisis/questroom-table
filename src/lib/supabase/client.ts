import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { isConnectionKnownLost, reportConnectionDoubt, reportRequestFailure, reportServerAnswer } from './connection.ts'
import type { Database } from './database.types.ts'
import { toAppError } from './errors.ts'
import { toViewingRequest } from '../view-as/view-as.ts'

// Requests that hang longer than this count as "no connection" (state 7)
const TIMEOUT_MS = 10000
const PROBE_TIMEOUT_MS = 3000
// A silent loss of the connection shows on an idle page only when a heartbeat of Realtime stays without an answer:
// after two intervals at the latest
const HEARTBEAT_INTERVAL_MS = 10000

// The supabase-js default key, spelled out so the session store can see a saved session without waiting for
// getSession: with an expired token and no network, getSession retries the refresh for up to 30 s.
// Changing it signs everyone out.
export const AUTH_STORAGE_KEY = `sb-${new URL(import.meta.env.VITE_SUPABASE_URL).hostname.split('.')[0]}-auth-token`

const PUBLISHABLE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
const TOKEN_RETRY_DELAY_MS = 5000

export function hasStoredSession(): boolean {
  return localStorage.getItem(AUTH_STORAGE_KEY) !== null
}

// After a failed refresh supabase-js gives the same failure back for a minute without asking the server, even when the
// connection is there again. Everyone who asks here has made a pause already.
export function forgetRefreshFailure() {
  supabase.auth['lastRefreshFailure'] = null
}

// Can the server be reached right now? Asked past the client: no token to wait for, no repeats, no report of its own.
// A tiny read of the database, so that a stopped one counts too. It carries the saved token as it is: nothing goes out
// as a guest's while a session is saved, and a refusal of an expired token is an answer as well
export async function isServerReachable(): Promise<boolean> {
  try {
    const token = JSON.parse(localStorage.getItem(AUTH_STORAGE_KEY) ?? 'null')?.access_token
    const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/rest/v1/profiles?select=id&limit=1`, {
      headers: { apikey: PUBLISHABLE_KEY, ...(token && { Authorization: `Bearer ${token}` }) },
      cache: 'no-store',
      signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
    })
    return response.status < 500
  } catch {
    return false
  }
}

// Without a token supabase-js sends the request as a guest's. While a session is saved this means that the token has
// expired and the refresh has not reached the server: a guest would only be refused.
// A refused refresh removes the saved session, so waiting for the connection cannot go on forever.
function isGuestRequestOfParticipant(url: RequestInfo | URL, init: RequestInit): boolean {
  const { pathname } = new URL(url instanceof Request ? url.url : url)
  if (pathname.startsWith('/auth/')) return false
  const authorization = new Headers(init.headers).get('Authorization')
  return (authorization === null || authorization === `Bearer ${PUBLISHABLE_KEY}`) && hasStoredSession()
}

// A channel joined as a guest stays silent for good, so a saved session waits here for its token
async function waitForRealtimeToken(): Promise<string> {
  for (;;) {
    const { data } = await supabase.auth.getSession()
    if (data.session) return data.session.access_token
    if (!hasStoredSession()) return PUBLISHABLE_KEY
    await new Promise((resolve) => setTimeout(resolve, TOKEN_RETRY_DELAY_MS))
    forgetRefreshFailure()
  }
}

// Realtime asks on every heartbeat: all of them share one wait
let realtimeToken: Promise<string> | null = null
function getRealtimeToken(): Promise<string> {
  realtimeToken ??= waitForRealtimeToken().finally(() => (realtimeToken = null))
  return realtimeToken
}

export const supabase: SupabaseClient<Database> = createClient<Database>(
  import.meta.env.VITE_SUPABASE_URL,
  PUBLISHABLE_KEY,
  {
    auth: { storageKey: AUTH_STORAGE_KEY },
    realtime: { accessToken: getRealtimeToken, heartbeatIntervalMs: HEARTBEAT_INTERVAL_MS },
    global: {
      fetch: async (url: RequestInfo | URL, init: RequestInit = {}) => {
        if (isGuestRequestOfParticipant(url, init)) {
          forgetRefreshFailure()
          // Status 0, so toAppError makes it `network`. The refresh has been repeated for up to 30 s already:
          // with this name postgrest-js does not start it three times more before it reports the failure
          const error = new DOMException('The session token could not be refreshed', 'AbortError')
          reportConnectionDoubt(toAppError(error, 0))
          throw error
        }
        const request = toViewingRequest(url, init)
        const timeout = AbortSignal.timeout(TIMEOUT_MS)
        // ponytail: AbortSignal.any needs Safari 17.4+; older browsers keep the caller's signal and lose the timeout
        const signal = !init.signal ? timeout : AbortSignal.any ? AbortSignal.any([timeout, init.signal]) : init.signal
        try {
          const response = await fetch(url, { ...request, signal })
          if (response.status >= 500) reportConnectionDoubt()
          else reportServerAnswer()
          return response
        } catch (error) {
          // Aborted by the caller: says nothing about the connection
          if (init.signal?.aborted) throw error
          const address = String(url instanceof Request ? url.url : url)
          // Pictures may time out on a slow network while the server answers: they only ask for a check
          if (address.includes('/storage/')) reportConnectionDoubt()
          else reportRequestFailure(address)
          // postgrest-js repeats a failed read three times by itself. While the connection is known to be lost that
          // only multiplies the requests: with this name it does not
          if (isConnectionKnownLost()) throw new DOMException(String(error), 'AbortError')
          throw error
        }
      },
    },
  },
)
