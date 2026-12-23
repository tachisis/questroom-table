// Unsaved texts of the open form: every way out of it (another card, tab, section, «Выйти») asks the same question
import { untrack } from 'svelte'

export interface EditedForm {
  isBusy: () => boolean
  isDirty: () => boolean
  // What the form says went wrong, one text per kind of save (a picture, a map), empty while there is nothing.
  // A new save clears its own text first.
  errors?: () => string[]
  save: () => Promise<boolean>
  discard: () => void
}

export class LeaveGuard {
  // What to do after the question is answered; null while there is no question
  pending = $state.raw<(() => void) | null>(null)
  saving = $state(false)
  // Asked during a save or an upload: answered when it ends
  #waiting = $state.raw<(() => void) | null>(null)
  // Errors that were on the screen by then: they are not about the save that is being waited for
  #knownErrors: string[] = []
  #form: EditedForm | null = null

  // Returns the cleanup for $effect
  watch(form: EditedForm): () => void {
    this.#form = form
    return () => {
      if (this.#form === form) this.#form = null
    }
  }

  // The browser asks before a reload or closing the tab
  get isUnsaved(): boolean {
    return !!this.#form && (this.#form.isDirty() || this.#form.isBusy())
  }

  // The contract of router.setBeforeLeaveGuard: true to leave now, false when proceed runs later or never
  allows = (proceed: () => void): boolean => {
    if (!this.#form || (!this.#form.isDirty() && !this.#form.isBusy())) return true
    if (this.#form.isBusy()) {
      this.#waiting = proceed
      this.#knownErrors = this.#form.errors?.() ?? []
    } else this.pending = proceed
    return false
  }

  // Runs in an $effect of the screen
  resume() {
    const proceed = this.#waiting
    if (!proceed || this.#form?.isBusy()) return
    this.#waiting = null
    // The master must see the error; a second press leaves
    const hasFailed = this.#form?.errors?.().some((error, index) => error && !this.#knownErrors[index])
    if (!hasFailed) untrack(() => this.leave(proceed))
  }

  leave = (proceed: () => void) => {
    if (this.allows(proceed)) proceed()
  }

  async save() {
    const proceed = this.pending
    if (!proceed || !this.#form || this.saving) return
    this.saving = true
    const saved = await this.#form.save()
    this.saving = false
    this.pending = null
    // The form shows what went wrong
    if (saved) proceed()
  }

  discard() {
    const proceed = this.pending
    this.#form?.discard()
    this.pending = null
    proceed?.()
  }

  stay() {
    this.pending = null
    this.#waiting = null
  }
}
