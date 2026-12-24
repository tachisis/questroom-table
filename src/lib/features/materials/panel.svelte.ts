// What is open in the main block of a tab: one location or article, or its form. Shared by «Локации» and «Мир».
import { ChangeQueue } from './change-queue.svelte.ts'
import type { LeaveGuard } from './leave-guard.svelte.ts'

export class MaterialsPanel extends ChangeQueue {
  // null while the main block shows the list
  mode = $state<'view' | 'form' | null>(null)
  // A new location or article has no id until its first save
  id = $state<string | null>(null)
  // Grows with every opening: a form opened again starts anew
  openings = $state(0)
  // The picture that is open large
  zoomed = $state<string | null>(null)
  // Belongs to the save of the form, which is about to close
  #warning = ''
  #guard: LeaveGuard

  constructor(guard: LeaveGuard, reload: () => Promise<void>) {
    super(reload)
    this.#guard = guard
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
}
