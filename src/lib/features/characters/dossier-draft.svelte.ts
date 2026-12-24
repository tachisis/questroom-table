// A dossier while the master edits it. It saves itself (docs/autosave.md).
import {
  readCharacterSecrets,
  saveCharacter,
  type CharacterSecret,
  type Dossier,
} from '../../repositories/characters.ts'
import { supabase } from '../../supabase/client.ts'
import { Autosave } from '../materials/autosave.svelte.ts'
import { prepareImage } from '../scene-editor/image-processing.ts'

// The key tells one secret from another: they have no ids of their own
export type SecretEntry = CharacterSecret & { key: string }
export interface DossierFields {
  name: string
  alias: string
  role_description: string
  age: string
  occupation: string
  status: Dossier['status']
  biography: string
  relations: string[]
  // The path of the saved photo, or a file that is not uploaded yet
  portrait: File | string | null
  secrets: SecretEntry[]
}

interface DossierDraftOptions {
  isSeenByPlayers: () => boolean
  oncreated: (id: string) => void
  onsaved: (hasLeftover: boolean) => Promise<void>
}

const PHOTO_LIMITS = { maxBytes: 51_200, maxDimension: 1920 }

const isBlank = (secret: SecretEntry) => !secret.body.trim()
const isComplete = (secret: SecretEntry) =>
  !isBlank(secret) && (secret.visibility !== 'selected' || secret.readers.length > 0)

function normalizeSecret({ key, body, visibility, readers }: SecretEntry): SecretEntry {
  return { key, body, visibility, readers: visibility === 'selected' ? [...readers].sort() : [] }
}

// Without the keys, as the server knows them
const toServer = (secrets: SecretEntry[]): CharacterSecret[] =>
  secrets.map(({ body, visibility, readers }) => ({ body, visibility, readers }))

export class DossierDraft {
  // null until the first save
  id = $state<string | null>(null)
  readonly form: Autosave<DossierFields>
  // The chosen file: its preview stays on the screen while the saved one is on its way
  photo = $state.raw<File | null>(null)
  isPreparingPhoto = $state(false)
  photoError = $state('')
  #storedSecrets: CharacterSecret[]

  constructor(initial: Dossier | undefined, secrets: CharacterSecret[], options: DossierDraftOptions) {
    this.id = initial?.id ?? null
    this.#storedSecrets = secrets
    const npcId = initial ? initial.npc_id : crypto.randomUUID()
    let hasLeftover = false
    this.form = new Autosave<DossierFields>({
      initial: {
        name: initial?.name ?? '',
        alias: initial?.alias ?? '',
        role_description: initial?.role_description ?? '',
        age: initial?.age ?? '',
        occupation: initial?.occupation ?? '',
        status: initial?.status ?? 'unknown',
        biography: initial?.biography ?? '',
        relations: initial?.relations ?? [],
        portrait: initial?.portrait_path ?? null,
        secrets: secrets.map((secret) => ({ ...secret, key: crypto.randomUUID() })),
      },
      isNew: !initial,
      isSeenByPlayers: options.isSeenByPlayers,
      normalize: (fields) => ({
        ...fields,
        name: fields.name.trim(),
        alias: fields.alias.trim(),
        relations: [...fields.relations].sort(),
        // One that is not finished keeps its last complete text on the server and does not hold back the rest
        secrets: fields.secrets.flatMap((secret) => {
          if (isComplete(secret)) return [normalizeSecret(secret)]
          return this.form?.saved.secrets.find(({ key }) => key === secret.key) ?? []
        }),
      }),
      findMissing: ({ name, alias, age }) => {
        if (!name && !alias) return 'Чтобы сохранить, укажи ФИО или кличку.'
        return /^([0-9]+|неизвестен)?$/.test(age) ? '' : 'Возраст — число или «неизвестен».'
      },
      findUnfinished: ({ secrets: entries }) => {
        // An empty one that was never saved is nothing to lose
        const unfinished = entries.filter(
          (secret) =>
            !isComplete(secret) && (!isBlank(secret) || this.form?.saved.secrets.some(({ key }) => key === secret.key)),
        )
        if (!unfinished.length) return ''
        return unfinished.some(isBlank)
          ? 'Тайна без текста не сохранена. Допиши её или удали.'
          : 'Тайна не сохранена: выбери, кто её видит.'
      },
      write: async ({ portrait, secrets: entries, ...fields }, _isNew, saved) => {
        const sent = toServer(entries)
        const result = await saveCharacter(
          supabase,
          { ...fields, id: this.id, npc_id: npcId, portrait_path: typeof portrait === 'string' ? portrait : null },
          sent,
          this.#storedSecrets,
          portrait instanceof File ? portrait : null,
          typeof saved.portrait === 'string' ? saved.portrait : null,
        )
        hasLeftover = !result.cleaned
        this.#storedSecrets = await this.#readStored(result.id, sent)
        if (!this.id) {
          this.id = result.id
          options.oncreated(result.id)
        }
        return { portrait: result.path }
      },
      onsaved: () => options.onsaved(hasLeftover),
      describeError: (cause) => {
        console.error(cause)
        return 'Не удалось сохранить досье. Если права изменились, закрой форму и открой её заново.'
      },
    })
  }

  // The next save must name the secrets exactly as the server returns them, down to the order of the readers.
  // What differs in more than the order was changed by somebody else: then the next save is refused.
  async #readStored(id: string, sent: CharacterSecret[]): Promise<CharacterSecret[]> {
    try {
      const stored = await readCharacterSecrets(supabase, id)
      const sorted = stored.map(({ body, visibility, readers }) => ({ body, visibility, readers: [...readers].sort() }))
      return JSON.stringify(sorted) === JSON.stringify(sent) ? stored : sent
    } catch {
      return sent
    }
  }

  async choosePhoto(file: File) {
    this.photoError = ''
    this.isPreparingPhoto = true
    try {
      const prepared = await prepareImage(file, PHOTO_LIMITS)
      // Another one has been chosen or removed meanwhile
      if (this.photo === file) this.form.draft.portrait = prepared
    } catch (cause) {
      console.error(cause)
      if (this.photo === file) {
        this.photo = null
        this.photoError = 'Фото не подошло. Выбери другое.'
      }
    } finally {
      this.isPreparingPhoto = false
    }
  }

  removePhoto = () => {
    this.photo = null
    this.photoError = ''
    this.form.draft.portrait = null
  }

  discard = () => {
    this.form.discard()
    this.photo = null
    this.photoError = ''
  }
}
