// A text field that saves itself: about 500 ms after the last keystroke, on blur and when it switches to
// another record. While a record has unsaved text, values from the server do not overwrite it.
const SAVE_DELAY_MS = 500

export class NoteDraft {
  value = $state('')
  #key: string | null = null
  // Unsaved text per record. An entry leaves only after its save succeeds, so a failed save of a record
  // the user already left is retried by the next flush.
  #pending = new Map<string, string>()
  // Saves run one at a time: an older text can never land after a newer one
  #queue: Promise<void> = Promise.resolve()
  #timer: ReturnType<typeof setTimeout> | undefined
  #save: (key: string, value: string) => Promise<void>
  #onError: (error: unknown) => void

  constructor(save: (key: string, value: string) => Promise<void>, onError: (error: unknown) => void) {
    this.#save = save
    this.#onError = onError
  }

  // Binds the draft to a record (a profile, an NPC, a scene) and takes the server's text when it is safe
  sync(key: string | null, serverValue: string) {
    if (key !== this.#key) {
      void this.flush()
      this.#key = key
    }
    const pending = key === null ? undefined : this.#pending.get(key)
    this.value = pending ?? serverValue
  }

  input(value: string) {
    this.value = value
    if (this.#key === null) return
    this.#pending.set(this.#key, value)
    clearTimeout(this.#timer)
    this.#timer = setTimeout(() => void this.flush(), SAVE_DELAY_MS)
  }

  flush(): Promise<void> {
    clearTimeout(this.#timer)
    this.#queue = this.#queue.then(() => this.#savePending())
    return this.#queue
  }

  async #savePending() {
    for (const [key, value] of this.#pending) {
      try {
        await this.#save(key, value)
      } catch (error) {
        // Keep this and the remaining texts for the next keystroke or blur
        this.#onError(error)
        return
      }
      // Typing during the save left a newer text: it stays for the next save
      if (this.#pending.get(key) === value) this.#pending.delete(key)
    }
  }
}
