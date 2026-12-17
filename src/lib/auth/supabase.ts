import { createClient } from '@supabase/supabase-js'
import type { Database } from '../supabase/database.types.ts'

// Requests that hang longer than this count as "no connection" (state 7)
const TIMEOUT_MS = 10000

export const supabase = createClient<Database>(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
  {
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
