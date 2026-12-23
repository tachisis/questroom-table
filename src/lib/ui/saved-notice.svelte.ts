// Tells when to show SavedMark: for a few seconds after a save, until the text changes again
const VISIBLE_MS = 4000

export class SavedNotice {
  visible = $state(false)
  #timer: ReturnType<typeof setTimeout> | undefined

  show() {
    clearTimeout(this.#timer)
    this.visible = true
    this.#timer = setTimeout(() => (this.visible = false), VISIBLE_MS)
  }

  hide() {
    clearTimeout(this.#timer)
    this.visible = false
  }
}
