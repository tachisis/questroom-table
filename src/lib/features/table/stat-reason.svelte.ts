// The reason the master writes for a stat change. It stays for a series of clicks and then clears itself,
// so that it does not stick to the next, unrelated change.
const CLEAR_AFTER_MS = 10_000

export class StatReason {
  value = $state('')
  #timer: ReturnType<typeof setTimeout> | undefined

  input(value: string) {
    clearTimeout(this.#timer)
    this.value = value
  }

  // The text for one change
  use(): string {
    clearTimeout(this.#timer)
    this.#timer = setTimeout(() => (this.value = ''), CLEAR_AFTER_MS)
    return this.value.trim()
  }

  clear() {
    clearTimeout(this.#timer)
    this.value = ''
  }
}
