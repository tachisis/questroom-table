import { createClient } from '@supabase/supabase-js'
import type { Database } from './database.types.ts'

// Requests that hang longer than this count as "no connection" (state 7)
const TIMEOUT_MS = 10000

// The supabase-js default key, spelled out so the session store can see a saved session without waiting for
// getSession: with an expired token and no network, getSession retries the refresh for up to 30 s.
// Changing it signs everyone out.
export const AUTH_STORAGE_KEY = `sb-${new URL(import.meta.env.VITE_SUPABASE_URL).hostname.split('.')[0]}-auth-token`

export const supabase = createClient<Database>(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
  {
    auth: { storageKey: AUTH_STORAGE_KEY },
    global: {
      fetch: (url: RequestInfo | URL, init: RequestInit = {}) => {
        const timeout = AbortSignal.timeout(TIMEOUT_MS)
        // ponytail: AbortSignal.any needs Safari 17.4+; older browsers keep the caller's signal and lose the timeout
        const signal = !init.signal ? timeout : AbortSignal.any ? AbortSignal.any([timeout, init.signal]) : init.signal
        return fetch(url, { ...init, signal })
      },
    },
  },
)
