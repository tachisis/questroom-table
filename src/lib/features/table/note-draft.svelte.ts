// A text field that saves itself: about 500 ms after the last keystroke, on blur and when it switches to
// another record. While the user types, values from the server do not overwrite the text.
const SAVE_DELAY_MS = 500

export class NoteDraft {
  value = $state('')
  saving = $state(false)
  #key: string | null = null
  #dirty = false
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
      this.#dirty = false
      this.value = serverValue
      return
    }
    if (!this.#dirty && !this.saving) this.value = serverValue
  }

  input(value: string) {
    this.value = value
    this.#dirty = true
    clearTimeout(this.#timer)
    this.#timer = setTimeout(() => void this.flush(), SAVE_DELAY_MS)
  }

  async flush() {
    clearTimeout(this.#timer)
    const key = this.#key
    if (!this.#dirty || key === null) return
    const value = this.value
    this.#dirty = false
    this.saving = true
    try {
      await this.#save(key, value)
    } catch (error) {
      // Keep the text and try again on the next keystroke or blur
      if (this.#key === key) this.#dirty = true
      this.#onError(error)
    } finally {
      this.saving = false
    }
  }
}
