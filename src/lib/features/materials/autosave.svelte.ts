// A form of the master that saves itself (docs/autosave.md). What players see is written only when its field is left,
// so an unfinished text never reaches them; everything else about 500 ms after the last change.
// Fields are named in the markup with data-field: that is how the one being typed in is known.
import { tick } from 'svelte'
import type { SaveState } from '../../ui/save-state.ts'

const SAVE_DELAY_MS = 500
// A press on «Отмена» first takes the focus out of the field: the pause outlives the click
const CANCEL_PRESS_MS = 300

export interface AutosaveOptions<Fields extends object> {
  initial: Fields
  isNew: boolean
  // false: a new record is made only by the button
  createsItself?: boolean
  // Must be left before the text is written
  isSeenByPlayers: (field: keyof Fields) => boolean
  // As the server would keep it: without outer spaces, without what is not finished
  normalize?: (fields: Fields) => Fields
  // What must be filled in first, a sentence for the master; empty when the fields can be written
  findMissing: (fields: Fields) => string
  // Left out by normalize: it would be lost with the form
  findUnfinished?: (fields: Fields) => string
  // false: the change waits for the button, for example when it deletes something
  savesItself?: (fields: Fields) => boolean
  // Returns the fields that the server has changed, for example the path of an uploaded picture
  write: (fields: Fields, isNew: boolean, saved: Fields) => Promise<Partial<Fields> | void>
  // The lists are read again; the form still counts as saving
  onsaved?: () => Promise<unknown>
  describeError: (cause: unknown) => string
}

function isEqual(a: unknown, b: unknown): boolean {
  return a === b || (!(a instanceof File) && !(b instanceof File) && JSON.stringify(a) === JSON.stringify(b))
}

// Plain values. A file stays the same object: that is how a new one is told from the old one.
function copyFields<Fields extends object>(fields: Fields): Fields {
  return Object.fromEntries(
    Object.entries(fields).map(([key, value]) => [key, value instanceof File ? value : $state.snapshot(value)]),
  ) as Fields
}

function isTextField(element: Element | null): element is HTMLElement {
  if (element instanceof HTMLTextAreaElement) return true
  return element instanceof HTMLInputElement && !['checkbox', 'radio', 'file', 'button'].includes(element.type)
}

export class Autosave<Fields extends object> {
  draft: Fields = $state()!
  saved: Fields = $state.raw()!
  isNew = $state(false)
  saving = $state(false)
  error = $state('')
  #options: AutosaveOptions<Fields>
  #root: HTMLElement | null = null
  #running: Promise<boolean> | null = null
  // What the server refused: sent again only by the button or after a change
  #refused: Fields | null = null
  // The answer may be lost after the record is made: another try by itself could make a second one
  #isCreateUncertain = false
  #isPaused = $state(false)

  constructor(options: AutosaveOptions<Fields>) {
    this.#options = options
    this.isNew = options.isNew
    this.saved = this.#normalize(options.initial)
    this.draft = copyFields(options.initial)
  }

  #normalize(fields: Fields): Fields {
    const plain = copyFields(fields)
    return this.#options.normalize?.(plain) ?? plain
  }

  #differs(fields: Fields, from: Fields): boolean {
    return (Object.keys(from) as (keyof Fields)[]).some((key) => !isEqual(fields[key], from[key]))
  }

  readonly #ready = $derived.by(() => this.#normalize(this.draft))
  readonly #isChanged = $derived(this.#differs(this.#ready, this.saved))
  readonly missing = $derived.by(() => this.#options.findMissing(this.#ready))
  readonly unfinished = $derived.by(() => this.#options.findUnfinished?.(this.draft) ?? '')
  readonly isDirty = $derived(this.#isChanged || !!this.unfinished)
  // The button has something to write
  readonly canSave = $derived(this.#isChanged && !this.missing && !this.saving)
  readonly state = $derived.by<SaveState>(() => {
    if (this.saving) return 'saving'
    if (this.isDirty) return this.error ? 'error' : 'dirty'
    return this.isNew ? 'idle' : 'saved'
  })

  // Leaving the form writes what is left without a question
  get canSaveOnLeave(): boolean {
    return this.canSave && !this.error && this.#savesItself(this.#ready)
  }

  #savesItself(fields: Fields): boolean {
    if (this.isNew && (this.#options.createsItself === false || this.#isCreateUncertain)) return false
    return this.#options.savesItself?.(fields) ?? true
  }

  discard = () => {
    this.draft = copyFields(this.saved)
    this.error = ''
  }

  // Nothing is written until resume; resolves when the running save has ended. For a deletion.
  stop = async () => {
    this.#isPaused = true
    await this.#running
  }
  resume = () => void (this.#isPaused = false)

  // Everything that is typed, also in the field that is not left yet.
  // Resolves to false when something is still not saved: the form says what.
  save = async (): Promise<boolean> => {
    while (this.#running) await this.#running
    if (!this.#isChanged) return !this.unfinished
    if (this.missing) return false
    return (await this.#write(this.#normalize(this.draft))) && !this.unfinished
  }

  // The field in which the master is typing keeps its last saved value
  #withoutTyped(): Fields {
    const fields = this.#normalize(this.draft)
    const active = document.activeElement
    if (!isTextField(active) || !this.#root?.contains(active)) return fields
    const names = active.closest<HTMLElement>('[data-field]')?.dataset.field?.split(' ') ?? []
    for (const name of names as (keyof Fields & string)[]) {
      if (this.isNew || this.#options.isSeenByPlayers(name)) fields[name] = this.saved[name]
    }
    return fields
  }

  #saveByItself = () => {
    // The end of a running save starts the count again, see attach
    if (this.#running || this.#isPaused || !this.#root) return
    const fields = this.#withoutTyped()
    if (!this.#differs(fields, this.saved) || this.#options.findMissing(fields) || !this.#savesItself(fields)) return
    if (this.#refused && !this.#differs(fields, this.#refused)) return
    void this.#write(fields)
  }

  #write(fields: Fields): Promise<boolean> {
    const before = copyFields(this.draft)
    this.saving = true
    this.error = ''
    this.#refused = null
    const run = async () => {
      try {
        const changed = (await this.#options.write(fields, this.isNew, this.saved)) ?? {}
        this.isNew = false
        this.saved = { ...fields, ...changed }
        // Not what has been changed again meanwhile
        for (const key of Object.keys(changed) as (keyof Fields)[])
          if (isEqual(this.draft[key], before[key])) this.draft[key] = this.saved[key]
        await this.#options.onsaved?.()
        return true
      } catch (cause) {
        this.error = this.#options.describeError(cause)
        this.#refused = fields
        if (this.isNew) this.#isCreateUncertain = true
        return false
      } finally {
        this.#running = null
        this.saving = false
      }
    }
    this.#running = run()
    return this.#running
  }

  // For {@attach} on the element that holds all the fields and the buttons of the form
  attach = (root: HTMLElement) => {
    this.#root = root
    let pauseTimer: ReturnType<typeof setTimeout> | undefined
    // The new focus is known only after the event
    const saveSoon = () => void tick().then(() => setTimeout(this.#saveByItself))
    const saveByEnter = (event: KeyboardEvent) => {
      const { target } = event
      if (event.key !== 'Enter' || event.isComposing || event.defaultPrevented) return
      if (!(target instanceof HTMLInputElement) || !isTextField(target) || !target.closest('[data-field]')) return
      event.preventDefault()
      void this.save()
    }
    // «Отмена» of a new record must not create it on the way
    const pauseForCancel = (event: PointerEvent) => {
      if (!(event.target instanceof Element) || !event.target.closest('[data-cancels-draft]')) return
      this.#isPaused = true
      clearTimeout(pauseTimer)
      const resume = () => (pauseTimer = setTimeout(() => (this.#isPaused = false), CANCEL_PRESS_MS))
      window.addEventListener('pointerup', resume, { once: true })
      window.addEventListener('pointercancel', resume, { once: true })
    }
    root.addEventListener('focusout', saveSoon)
    root.addEventListener('change', saveSoon)
    root.addEventListener('keydown', saveByEnter)
    root.addEventListener('pointerdown', pauseForCancel)

    // Counts from the last change, and once more after every save: the text may have been typed during it
    $effect(() => {
      void copyFields(this.draft)
      if (!this.isDirty || this.saving || this.#isPaused) return
      const timer = setTimeout(this.#saveByItself, SAVE_DELAY_MS)
      return () => clearTimeout(timer)
    })

    return () => {
      if (this.#root === root) this.#root = null
      clearTimeout(pauseTimer)
      root.removeEventListener('focusout', saveSoon)
      root.removeEventListener('change', saveSoon)
      root.removeEventListener('keydown', saveByEnter)
      root.removeEventListener('pointerdown', pauseForCancel)
    }
  }
}
