// Object URLs for private Storage files: downloaded with the participant's own rights, so a hidden photo
// stays closed (docs/decisions.md, 2026-12-15). One instance per screen; dispose() revokes everything.
import { downloadTableAsset, type TableAssetBucket } from '../../repositories/game-table.ts'
import { supabase } from '../../supabase/client.ts'

const RETRY_AFTER_MS = 10_000

export class TableAssetUrls {
  #urls = $state<Record<string, string>>({})
  #loading = new Set<string>()
  #failedAt = new Map<string, number>()
  // Read by url(): bumping it after a failure re-runs the callers, and their next call retries the download
  #retryTick = $state(0)
  #retryTimers = new Set<ReturnType<typeof setTimeout>>()
  #disposed = false

  // Starts the download on first use; the URL appears once it is ready
  url(bucket: TableAssetBucket, path: string | null | undefined): string | null {
    void this.#retryTick
    if (!path) return null
    const key = `${bucket}:${path}`
    const ready = this.#urls[key]
    if (ready) return ready
    const failedAt = this.#failedAt.get(key)
    if (!this.#loading.has(key) && (failedAt === undefined || Date.now() - failedAt > RETRY_AFTER_MS)) {
      this.#loading.add(key)
      // Deferred: the caller may be rendering, where state must not change
      queueMicrotask(() => void this.#load(key, bucket, path))
    }
    return null
  }

  async #load(key: string, bucket: TableAssetBucket, path: string) {
    try {
      const blob = await downloadTableAsset(supabase, bucket, path)
      if (this.#disposed) return
      this.#urls[key] = URL.createObjectURL(blob)
      this.#failedAt.delete(key)
    } catch (error) {
      console.error(error)
      this.#failedAt.set(key, Date.now())
      if (this.#disposed) return
      const timer = setTimeout(() => {
        this.#retryTimers.delete(timer)
        this.#retryTick += 1
      }, RETRY_AFTER_MS + 100)
      this.#retryTimers.add(timer)
    } finally {
      this.#loading.delete(key)
    }
  }

  dispose() {
    this.#disposed = true
    for (const timer of this.#retryTimers) clearTimeout(timer)
    for (const url of Object.values(this.#urls)) URL.revokeObjectURL(url)
  }
}
