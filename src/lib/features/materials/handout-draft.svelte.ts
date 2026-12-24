// A handout while the master edits it: either a text, or one picture with a caption. It saves itself (docs/autosave.md),
// except for a change of the kind: that deletes the previous content and waits for the button.
import { saveHandout, type Handout } from '../../repositories/handouts.ts'
import { supabase } from '../../supabase/client.ts'
import { prepareImage } from '../scene-editor/image-processing.ts'
import { Autosave } from './autosave.svelte.ts'
import { describeError } from './describe-error.ts'

type Kind = 'text' | 'picture'
export interface HandoutFields {
  title: string
  kind: Kind
  body: string
  // The path of the saved picture, or a file that is not uploaded yet
  picture: File | string | null
  caption: string
  notes: string
}

interface HandoutDraftOptions {
  isSeenByPlayers: () => boolean
  // hasLeftover: the old file stayed in Storage
  onsaved: (id: string, hasLeftover: boolean) => Promise<void>
}

const LIMITS = { maxBytes: 71_680, maxDimension: 1700 }

export class HandoutDraft {
  readonly id: string
  readonly form: Autosave<HandoutFields>
  // The chosen file on the screen
  previewUrl = $state<string | null>(null)
  preparing = $state(false)
  pictureError = $state('')
  #disposed = false

  constructor(initial: Handout | undefined, { isSeenByPlayers, onsaved }: HandoutDraftOptions) {
    this.id = initial?.id ?? crypto.randomUUID()
    let hasLeftover = false
    this.form = new Autosave<HandoutFields>({
      initial: {
        title: initial?.title ?? '',
        kind: initial?.imagePath ? 'picture' : 'text',
        body: initial?.body ?? '',
        picture: initial?.imagePath ?? null,
        caption: initial?.caption ?? '',
        notes: initial?.notes ?? '',
      },
      isNew: !initial,
      isSeenByPlayers: (field) => field !== 'notes' && isSeenByPlayers(),
      // The other kind stays in the form until it is closed, but is not saved
      normalize: (fields) => ({
        ...fields,
        title: fields.title.trim(),
        ...(fields.kind === 'text' ? { picture: null, caption: '' } : { body: '', caption: fields.caption.trim() }),
      }),
      findMissing: ({ title, kind, body, picture }) => {
        const missing = [
          ...(title ? [] : ['название']),
          ...(kind === 'text' ? (body.trim() ? [] : ['текст']) : picture ? [] : ['картинку']),
        ]
        return missing.length ? `Чтобы сохранить, добавь ${missing.join(' и ')}.` : ''
      },
      savesItself: ({ kind }) => this.form.isNew || kind === this.form.saved.kind,
      write: async ({ title, kind, body, picture, caption, notes }, isNew, saved) => {
        const isText = kind === 'text'
        const { isClean, path } = await saveHandout(
          supabase,
          this.id,
          isNew,
          { title, body: isText ? body : null, caption, notes },
          picture,
          typeof saved.picture === 'string' ? saved.picture : null,
        )
        hasLeftover = !isClean
        return { picture: path }
      },
      onsaved: () => onsaved(this.id, hasLeftover),
      describeError,
    })
  }

  // What the save will delete: the switch itself deletes nothing
  get swapWarning(): string {
    const { draft, saved, isNew } = this.form
    if (isNew || draft.kind === saved.kind) return ''
    return saved.kind === 'picture'
      ? 'Когда нажмёшь «Сохранить», картинка и подпись удалятся.'
      : 'Когда нажмёшь «Сохранить», прежний текст удалится.'
  }

  discard = () => {
    this.form.discard()
    this.#preview(null)
    this.pictureError = ''
  }

  async choosePicture(file: File) {
    if (this.preparing) return
    this.preparing = true
    this.pictureError = ''
    try {
      const picture = await prepareImage(file, LIMITS)
      if (this.#disposed) return
      this.form.draft.picture = picture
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

  dispose() {
    this.#disposed = true
    this.#preview(null)
  }
}
