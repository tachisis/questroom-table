// Title and text of an article or a section of the rules while the master edits them
import type { TextEntry } from '../../repositories/world.ts'
import { Autosave } from './autosave.svelte.ts'
import { describeError } from './describe-error.ts'

interface TextDraftOptions {
  isSeenByPlayers: () => boolean
  createsItself: boolean
  // Resolves to the id of what is saved
  write: (id: string | null, texts: TextEntry) => Promise<string>
  reload: () => Promise<void>
}

export class TextDraft {
  // null until the first save
  id = $state<string | null>(null)
  readonly form: Autosave<TextEntry>

  constructor(initial: (TextEntry & { id: string }) | undefined, options: TextDraftOptions) {
    this.id = initial?.id ?? null
    this.form = new Autosave<TextEntry>({
      initial: { title: initial?.title ?? '', body: initial?.body ?? '' },
      isNew: !initial,
      createsItself: options.createsItself,
      isSeenByPlayers: options.isSeenByPlayers,
      normalize: ({ title, body }) => ({ title: title.trim(), body }),
      findMissing: ({ title }) => (title ? '' : 'Чтобы сохранить, добавь заголовок.'),
      write: async (texts) => {
        this.id = await options.write(this.id, texts)
      },
      onsaved: options.reload,
      describeError,
    })
  }
}
