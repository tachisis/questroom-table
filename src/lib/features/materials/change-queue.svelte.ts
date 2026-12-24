// Changes that are saved at once: access, owner, removal. They go one at a time in the order of the presses, so quick
// presses on different records are all saved; a second press on what is being saved is ignored.
import { SvelteSet } from 'svelte/reactivity'
import { describeError } from './describe-error.ts'

export class ChangeQueue {
  error = $state('')
  // Keys of the changes that wait or run: usually the id of what is changed
  #saving = new SvelteSet<string>()
  #queue = Promise.resolve()
  #reload: () => Promise<void>

  constructor(reload: () => Promise<void>) {
    this.#reload = reload
  }

  isSaving = (key: string) => this.#saving.has(key)

  // `change` may run later: it must not read what can change by then.
  apply = async (key: string, change: () => Promise<unknown>) => {
    if (this.#saving.has(key)) return
    // An error stays until the presses that came with it are done
    if (!this.#saving.size) this.error = ''
    this.#saving.add(key)
    this.#queue = this.#queue.then(async () => {
      try {
        await change()
        await this.#reload()
      } catch (cause) {
        this.error = describeError(cause)
        // A refusal usually means that the list is out of date: a scene took the location meanwhile
        await this.#reload()
      }
      this.#saving.delete(key)
    })
    await this.#queue
  }
}
