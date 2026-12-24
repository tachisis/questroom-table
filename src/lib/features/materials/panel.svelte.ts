// What is open in the main block of a tab: one location or article, or its form. Shared by «Локации» and «Мир».
import { SvelteSet } from 'svelte/reactivity'
import { describeError } from './describe-error.ts'
import type { LeaveGuard } from './leave-guard.svelte.ts'

export class MaterialsPanel {
  // null while the main block shows the list
  mode = $state<'view' | 'form' | null>(null)
  // A new location or article has no id until its first save
  id = $state<string | null>(null)
  // Grows with every opening: a form opened again starts anew
  openings = $state(0)
  // The picture that is open large
  zoomed = $state<string | null>(null)
  error = $state('')
  // Ids of locations, maps and articles whose change waits or runs
  #saving = new SvelteSet<string>()
  #queue = Promise.resolve()
  // Belongs to the save of the form, which is about to close
  #warning = ''
  #guard: LeaveGuard
  #reload: () => Promise<void>

  constructor(guard: LeaveGuard, reload: () => Promise<void>) {
    this.#guard = guard
    this.#reload = reload
  }

  view = (id: string) => this.#open('view', id)
  edit = (id: string) => this.#open('form', id)
  add = () => this.#open('form', null)
  close = () => this.#open(null, null)
  // Back from a form to what has been edited; a new one that was never saved has nothing to show
  finish = () => this.#open(this.id ? 'view' : null, this.id)

  #open(mode: typeof this.mode, id: string | null) {
    this.#guard.leave(() => {
      this.zoomed = null
      this.error = this.#warning
      this.#warning = ''
      this.mode = mode
      this.id = id
      this.openings += 1
    })
  }

  warnAfterForm = (text: string) => (this.#warning = text)

  isSaving = (id: string) => this.#saving.has(id)

  // Changes that are saved at once: access, removal. They go one at a time in the order of the presses, so quick
  // presses on different locations are all saved; a second press on what is being saved is ignored.
  // `change` may run later: it must not read what can change by then.
  apply = async (id: string, change: () => Promise<unknown>) => {
    if (this.#saving.has(id)) return
    // An error stays until the presses that came with it are done
    if (!this.#saving.size) this.error = ''
    this.#saving.add(id)
    this.#queue = this.#queue.then(async () => {
      try {
        await change()
        await this.#reload()
      } catch (cause) {
        this.error = describeError(cause)
      }
      this.#saving.delete(id)
    })
    await this.#queue
  }
}
