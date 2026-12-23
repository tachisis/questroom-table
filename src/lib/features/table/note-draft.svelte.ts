// A text field that saves itself: about 500 ms after the last keystroke, on blur and when it switches to
// another record. While a record has unsaved text, values from the server do not overwrite it.
import { SavedNotice } from '../../ui/saved-notice.svelte.ts'

const SAVE_DELAY_MS = 500

// Every draft on screen, so an action that freezes the records (ending a scene) can save them all first
const drafts = new Set<NoteDraft>()

// Resolves to false if any text could not be saved; the draft has already reported the error
export async function flushAllDrafts(): Promise<boolean> {
  const results = await Promise.all([...drafts].map((draft) => draft.flush()))
  return results.every(Boolean)
}

export class NoteDraft {
  value = $state('')
  // For SavedMark: the text on the screen has just reached the server
  readonly saved = new SavedNotice()
  #key: string | null = null
  // Unsaved text per record. An entry leaves only after its save succeeds, so a failed save of a record
  // the user already left is retried by the next flush.
  #pending = new Map<string, string>()
  // Saves run one at a time: an older text can never land after a newer one
  #queue: Promise<boolean> = Promise.resolve(true)
  #timer: ReturnType<typeof setTimeout> | undefined
  #save: (key: string, value: string) => Promise<void>
  #onError: (error: unknown) => void

  constructor(save: (key: string, value: string) => Promise<void>, onError: (error: unknown) => void) {
    this.#save = save
    this.#onError = onError
    drafts.add(this)
  }

  // Saves what is left and forgets the draft; call when its field leaves the screen
  // A disposed draft stays in the set until its last save ends, so flushAllDrafts still waits for it.
  dispose(): Promise<boolean> {
    const saved = this.flush()
    void saved.finally(() => drafts.delete(this))
    return saved
  }

  // Binds the draft to a record (a profile, an NPC, a scene) and takes the server's text when it is safe
  sync(key: string | null, serverValue: string) {
    if (key !== this.#key) {
      void this.flush()
      this.#key = key
      this.saved.hide()
    }
    const pending = key === null ? undefined : this.#pending.get(key)
    this.value = pending ?? serverValue
  }

  input(value: string) {
    this.value = value
    if (this.#key === null) return
    this.#pending.set(this.#key, value)
    this.saved.hide()
    clearTimeout(this.#timer)
    this.#timer = setTimeout(() => void this.flush(), SAVE_DELAY_MS)
  }

  // Drops unsaved texts of all the other records: they accept no writes any more, and one failed save holds back the rest
  keepOnly(key: string | null) {
    for (const other of [...this.#pending.keys()]) if (other !== key) this.#pending.delete(other)
  }

  flush(): Promise<boolean> {
    clearTimeout(this.#timer)
    this.#queue = this.#queue.then(() => this.#savePending())
    return this.#queue
  }

  async #savePending(): Promise<boolean> {
    for (const [key, value] of this.#pending) {
      try {
        await this.#save(key, value)
      } catch (error) {
        // Dropped by keepOnly while the save was running: nobody waits for it
        if (!this.#pending.has(key)) continue
        // Keep this and the remaining texts for the next keystroke or blur
        this.#onError(error)
        return false
      }
      // Typing during the save left a newer text: it stays for the next save
      if (this.#pending.get(key) !== value) continue
      this.#pending.delete(key)
      if (key === this.#key) this.saved.show()
    }
    return true
  }
}
