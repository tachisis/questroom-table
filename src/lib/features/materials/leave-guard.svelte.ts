// Unsaved texts of the open form: every way out of it (another card, tab, section, «Выйти») asks the same question
export interface EditedForm {
  isBusy: () => boolean
  isDirty: () => boolean
  save: () => Promise<boolean>
  discard: () => void
}

export class LeaveGuard {
  // What to do after the question is answered; null while there is no question
  pending = $state.raw<(() => void) | null>(null)
  saving = $state(false)
  #form: EditedForm | null = null

  // Returns the cleanup for $effect
  watch(form: EditedForm): () => void {
    this.#form = form
    return () => {
      if (this.#form === form) this.#form = null
    }
  }

  // The contract of router.setBeforeLeaveGuard: true to leave now, false after a question or during a save
  allows = (proceed: () => void): boolean => {
    if (!this.#form || (!this.#form.isDirty() && !this.#form.isBusy())) return true
    if (!this.#form.isBusy()) this.pending = proceed
    return false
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
