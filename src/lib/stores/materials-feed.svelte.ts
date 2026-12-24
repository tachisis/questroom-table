// One list of «Материалы» that keeps itself fresh: locations, articles or rules (docs/materials.md, «Синхронизация»).
// Every change of what players may see gives the same signal without details, and the list is read again.
import { supabase } from '../supabase/client.ts'
import { createReloader, type Reloader } from './reloader.ts'

// supabase.removeChannel is async: see game-table.svelte.ts
let channelCount = 0

export class MaterialsFeed<T> {
  // null until the first read
  data = $state.raw<T | null>(null)
  failed = $state(false)
  #reloader: Reloader
  #latestRead: Promise<void> = Promise.resolve()
  #stopped = false
  // Tables whose own events matter as well
  #tables: string[]
  #channel = supabase.channel(`questroom-materials-${++channelCount}`)

  constructor(read: () => Promise<T>, tables: string[] = []) {
    this.#tables = tables
    this.#reloader = createReloader(
      read,
      (data) => {
        this.data = data
        this.failed = false
      },
      (error) => {
        console.error(error)
        this.failed = true
      },
    )
  }

  // Returns the cleanup for $effect or onMount
  start(): () => void {
    const refresh = () => void this.#read()
    refresh()
    for (const table of ['materials_refresh', ...this.#tables])
      this.#channel.on('postgres_changes', { event: 'UPDATE', schema: 'public', table }, refresh)
    this.#channel
      // The server starts to listen to the table later than SUBSCRIBED: read once more when it does,
      // and after every reconnect
      .on('system', {}, (payload: { extension?: string; status?: string }) => {
        if (payload.extension === 'postgres_changes' && payload.status === 'ok') refresh()
      })
    const subscribe = () => {
      if (!this.#stopped) this.#channel.subscribe()
    }
    // A channel opened without a token is a guest's and stays silent (docs/architecture.md)
    supabase.realtime.setAuth().then(subscribe, subscribe)
    return () => {
      this.#stopped = true
      this.#reloader.dispose()
      void supabase.removeChannel(this.#channel)
    }
  }

  #read() {
    this.#latestRead = this.#reloader.reload()
    return this.#latestRead
  }

  // Resolves when the newest read is done: a signal may start one that replaces this one, and the caller needs its data
  reload = async () => {
    let read = this.#read()
    await read
    while (read !== this.#latestRead) {
      read = this.#latestRead
      await read
    }
  }

  retry = () => {
    this.failed = false
    void this.#read()
  }
}
