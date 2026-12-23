// Title and text of an article or a section of the rules while the master edits them
import type { TextEntry } from '../../repositories/world.ts'
import { describeError } from './describe-error.ts'

export class TextDraft {
  // null until the first save
  id = $state<string | null>(null)
  title = $state('')
  body = $state('')
  titleMissing = $state(false)
  saving = $state(false)
  error = $state('')
  #saved = $state.raw<TextEntry>({ title: '', body: '' })
  #write: (id: string | null, texts: TextEntry) => Promise<string>

  constructor(
    initial: (TextEntry & { id: string }) | undefined,
    write: (id: string | null, texts: TextEntry) => Promise<string>,
  ) {
    this.#write = write
    if (!initial) return
    this.id = initial.id
    this.#saved = { title: initial.title, body: initial.body }
    this.discard()
  }

  get isDirty() {
    return this.title !== this.#saved.title || this.body !== this.#saved.body
  }

  discard() {
    this.title = this.#saved.title
    this.body = this.#saved.body
    this.titleMissing = false
  }

  async save(): Promise<boolean> {
    if (this.saving) return false
    this.error = ''
    this.titleMissing = !this.title.trim()
    if (this.titleMissing) return false
    this.saving = true
    const sentTitle = this.title
    const texts = { title: sentTitle.trim(), body: this.body }
    try {
      this.id = await this.#write(this.id, texts)
      this.#saved = texts
      // Whatever has been typed since then stays and is still unsaved
      if (this.title === sentTitle) this.title = texts.title
      return true
    } catch (cause) {
      this.error = describeError(cause)
      return false
    } finally {
      this.saving = false
    }
  }
}
