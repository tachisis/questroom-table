// Unsaved texts of the open form: every way out of it (another card, tab, section, «Выйти») asks the same question
import { untrack } from 'svelte'

export interface EditedForm {
  isBusy: () => boolean
  isDirty: () => boolean
  // The last thing saved without «Сохранить» (a picture, a map) has failed, and the form says so
  hasFailed?: () => boolean
  save: () => Promise<boolean>
  discard: () => void
}

export class LeaveGuard {
  // What to do after the question is answered; null while there is no question
  pending = $state.raw<(() => void) | null>(null)
  saving = $state(false)
  // Asked during a save or an upload: answered when it ends
  #waiting = $state.raw<(() => void) | null>(null)
  #form: EditedForm | null = null

  // Returns the cleanup for $effect
  watch(form: EditedForm): () => void {
    this.#form = form
    return () => {
      if (this.#form === form) this.#form = null
    }
  }

  // The contract of router.setBeforeLeaveGuard: true to leave now, false when proceed runs later or never
  allows = (proceed: () => void): boolean => {
    if (!this.#form || (!this.#form.isDirty() && !this.#form.isBusy())) return true
    if (this.#form.isBusy()) this.#waiting = proceed
    else this.pending = proceed
    return false
  }

  // Runs in an $effect of the screen
  resume() {
    const proceed = this.#waiting
    if (!proceed || this.#form?.isBusy()) return
    this.#waiting = null
    // The master must see the error; a second press leaves
    if (!this.#form?.hasFailed?.()) untrack(() => this.leave(proceed))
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
  }
}
