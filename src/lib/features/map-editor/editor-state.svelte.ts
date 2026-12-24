// The drawing in the editor: its elements, the chosen one and the steps that can be undone (docs/map-editor.md)
import { MAX_ELEMENTS, type MapElement } from './drawing.ts'

const MAX_STEPS = 100

export class EditorState {
  elements = $state.raw<MapElement[]>([])
  selectedId = $state<string | null>(null)
  #past = $state.raw<MapElement[][]>([])
  #future = $state.raw<MapElement[][]>([])
  #saved = $state.raw<MapElement[]>([])
  // The list before the drag that is going on; the drag as a whole is one step
  #dragStart: MapElement[] | null = null
  // Typing in one field or holding an arrow is one step too
  #lastKey: string | null = null

  readonly selected = $derived(this.elements.find((element) => element.id === this.selectedId))
  readonly isDirty = $derived(this.elements !== this.#saved)
  readonly canUndo = $derived(this.#past.length > 0)
  readonly canRedo = $derived(this.#future.length > 0)
  readonly isFull = $derived(this.elements.length >= MAX_ELEMENTS)

  open(elements: MapElement[]) {
    this.elements = this.#saved = elements
    this.#past = this.#future = []
    this.selectedId = null
  }

  markSaved(elements: MapElement[]) {
    this.#saved = elements
  }

  discard() {
    this.open(this.#saved)
  }

  // Changes with the same key in a row are one step
  change(next: MapElement[], key: string | null = null) {
    if (next === this.elements) return
    if (!key || key !== this.#lastKey) this.#remember(this.elements)
    this.#lastKey = key
    this.elements = next
  }

  startDrag() {
    this.#dragStart = this.elements
  }

  // Shows the drawing as it will be; the step is made at the end
  drag(next: MapElement[]) {
    if (this.#dragStart) this.elements = next
  }

  endDrag(isCancelled = false) {
    const start = this.#dragStart
    this.#dragStart = null
    if (!start || start === this.elements) return
    if (isCancelled) this.elements = start
    else {
      this.#remember(start)
      this.#lastKey = null
    }
  }

  undo() {
    this.#step(-1)
  }

  redo() {
    this.#step(1)
  }

  #step(direction: -1 | 1) {
    if (this.#dragStart) return
    const from = direction < 0 ? this.#past : this.#future
    const next = from.at(-1)
    if (!next) return
    const rest = from.slice(0, -1)
    if (direction < 0) {
      this.#past = rest
      this.#future = [...this.#future, this.elements]
    } else {
      this.#future = rest
      this.#past = [...this.#past, this.elements]
    }
    this.elements = next
    this.#lastKey = null
  }

  #remember(elements: MapElement[]) {
    this.#past = [...this.#past, elements].slice(-MAX_STEPS)
    this.#future = []
  }
}
