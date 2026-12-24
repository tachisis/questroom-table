// A handout while the master edits it: either a text, or one picture with a caption. Everything waits for «Сохранить».
import { saveHandout, type Handout } from '../../repositories/handouts.ts'
import { supabase } from '../../supabase/client.ts'
import { prepareImage } from '../scene-editor/image-processing.ts'
import { describeError } from './describe-error.ts'

type Kind = 'text' | 'picture'
interface Fields {
  title: string
  kind: Kind
  body: string
  // The path of the saved picture, or a file that is not uploaded yet
  picture: File | string | null
  caption: string
  notes: string
}

const LIMITS = { maxBytes: 71_680, maxDimension: 1700 }
const FIELD_NAMES = ['title', 'kind', 'body', 'picture', 'caption', 'notes'] as const

export class HandoutDraft {
  readonly id: string
  title = $state('')
  kind = $state<Kind>('text')
  body = $state('')
  picture = $state.raw<File | string | null>(null)
  caption = $state('')
  notes = $state('')
  // The chosen file on the screen
  previewUrl = $state<string | null>(null)
  preparing = $state(false)
  saving = $state(false)
  pictureError = $state('')
  error = $state('')
  // The old file stayed in Storage
  hasLeftover = false
  #saved = $state.raw<Fields>({ title: '', kind: 'text', body: '', picture: null, caption: '', notes: '' })
  #disposed = false
  #isNew: boolean

  constructor(initial: Handout | undefined) {
    this.id = initial?.id ?? crypto.randomUUID()
    this.#isNew = !initial
    if (!initial) return
    this.#saved = {
      title: initial.title,
      kind: initial.imagePath ? 'picture' : 'text',
      body: initial.body ?? '',
      picture: initial.imagePath,
      caption: initial.caption,
      notes: initial.notes,
    }
    this.discard()
  }

  get isDirty() {
    return FIELD_NAMES.some((name) => this[name] !== this.#saved[name])
  }

  // What is not filled yet, empty when it can be saved
  get missing(): string {
    const missing = [
      ...(this.title.trim() ? [] : ['название']),
      ...(this.kind === 'text' ? (this.body.trim() ? [] : ['текст']) : this.picture ? [] : ['картинку']),
    ]
    return missing.length ? `Чтобы сохранить, добавь ${missing.join(' и ')}.` : ''
  }

  // What the save will delete: the switch itself deletes nothing
  get swapWarning(): string {
    if (this.kind === this.#saved.kind) return ''
    if (this.#saved.kind === 'picture') return 'После сохранения картинка и подпись удалятся.'
    return this.#saved.body ? 'После сохранения прежний текст удалится.' : ''
  }

  discard() {
    for (const name of FIELD_NAMES) this.#set(name, this.#saved[name])
    this.#preview(null)
    this.pictureError = ''
  }

  #set<Name extends keyof Fields>(name: Name, value: Fields[Name]) {
    ;(this as Fields)[name] = value
  }

  async choosePicture(file: File) {
    if (this.preparing || this.saving) return
    this.preparing = true
    this.pictureError = ''
    try {
      const picture = await prepareImage(file, LIMITS)
      if (this.#disposed) return
      this.picture = picture
      this.#preview(picture)
    } catch (cause) {
      this.pictureError = describeError(cause)
    } finally {
      this.preparing = false
    }
  }

  #preview(file: File | null) {
    if (this.previewUrl) URL.revokeObjectURL(this.previewUrl)
    this.previewUrl = file ? URL.createObjectURL(file) : null
  }

  // Resolves to false when it is not saved
  async save(): Promise<boolean> {
    if (this.saving || this.preparing) return false
    this.error = this.missing
    if (this.error) return false
    this.saving = true
    const sent: Fields = {
      title: this.title,
      kind: this.kind,
      body: this.body,
      picture: this.picture,
      caption: this.caption,
      notes: this.notes,
    }
    const isText = sent.kind === 'text'
    const previousPath = typeof this.#saved.picture === 'string' ? this.#saved.picture : null
    try {
      const { isClean, path } = await saveHandout(
        supabase,
        this.id,
        this.#isNew,
        { title: sent.title.trim(), body: isText ? sent.body : null, caption: sent.caption.trim(), notes: sent.notes },
        isText ? null : sent.picture,
        previousPath,
      )
      this.#isNew = false
      this.hasLeftover = !isClean
      this.#saved = {
        ...sent,
        title: sent.title.trim(),
        body: isText ? sent.body : '',
        picture: path,
        caption: isText ? '' : sent.caption.trim(),
      }
      // Whatever has been changed since then stays and is still unsaved
      for (const name of FIELD_NAMES) if (this[name] === sent[name]) this.#set(name, this.#saved[name])
      return true
    } catch (cause) {
      this.error = describeError(cause)
      return false
    } finally {
      this.saving = false
    }
  }

  dispose() {
    this.#disposed = true
    this.#preview(null)
  }
}
