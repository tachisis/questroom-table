/// <reference types="vite/client" />

// Public keys only: everything with VITE_ ends up in the bundle
interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL: string
  readonly VITE_SUPABASE_PUBLISHABLE_KEY: string
}
