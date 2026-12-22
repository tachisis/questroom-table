// Re-reads one piece of data on demand: a Realtime event only says that something changed (docs/architecture.md)

// ponytail: fixed delay, no backoff, as in table-state.svelte.ts
const RETRY_DELAY_MS = 5000

export interface Reloader {
  reload: () => Promise<void>
  dispose: () => void
}

// The latest started read wins; a failed latest read retries after a pause
export function createReloader<T>(
  read: () => Promise<T>,
  apply: (value: T) => void,
  onError: (error: unknown) => void,
): Reloader {
  let version = 0
  let disposed = false
  let retryTimer: ReturnType<typeof setTimeout> | undefined

  async function reload() {
    if (disposed) return
    clearTimeout(retryTimer)
    const current = ++version
    try {
      const value = await read()
      if (disposed || current !== version) return
      apply(value)
    } catch (error) {
      if (disposed || current !== version) return
      // Scheduled first: onError may dispose the reloader
      retryTimer = setTimeout(() => void reload(), RETRY_DELAY_MS)
      onError(error)
    }
  }

  return {
    reload,
    dispose() {
      disposed = true
      version += 1
      clearTimeout(retryTimer)
    },
  }
}
