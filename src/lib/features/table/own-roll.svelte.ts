// The participant's own roll: its label, and the throw from the press of the button until the die leaves the table
// (docs/rolls.md). One for the page: the table and the smartphone view (docs/smartphone.md) replace each other when the
// window changes its size, and the typed label and a die in the air must survive that.
import { GAME } from '../../../game/game.ts'
import type { RollLabel, StatKey } from '../../repositories/game-table.ts'
import { gameTable } from '../../stores/game-table.svelte.ts'

// What the die is thrown for; fixed at the moment of the throw
export interface Throw {
  label: RollLabel | null
  requestId: string | null
  hidden: boolean
}

export const CUSTOM_LABEL = 'custom'

// The state of TableRollLabelField: an option of its list and the own text
export class RollLabelDraft {
  choice = $state('')
  customText = $state('')

  get label(): RollLabel | null {
    if (this.choice === CUSTOM_LABEL) {
      const text = this.customText.trim()
      return text ? { text, stat: null } : null
    }
    if (this.choice.startsWith('stat:')) {
      const stat = this.choice.slice('stat:'.length) as StatKey
      return { text: GAME.statLabels[stat], stat }
    }
    return this.choice ? { text: this.choice.slice('text:'.length), stat: null } : null
  }

  clear() {
    this.choice = ''
    this.customText = ''
  }
}

class OwnRoll {
  readonly labelDraft = new RollLabelDraft()
  // null: no own die on the table
  current = $state.raw<Throw | null>(null)
  // The value is on its way to the server. The next roll waits for the answer even when the die has left the table:
  // until then the master's request is still open, and a second roll would answer it twice.
  #recording = $state(false)
  // The die has landed: its value goes to the server once, whatever happens to the view
  #reported = $state(false)
  #views = 0

  // The result is not known yet: the die is in the air or its value is being recorded
  get rolling() {
    return this.#recording || (this.current !== null && !this.#reported)
  }

  // The button waits: the die is still on the table or its value is being recorded
  get busy() {
    return this.#recording || this.current !== null
  }

  // Every view with the roll button calls it while it is open. When none is left, the die and the label are gone.
  // Later: a view that replaces this one opens in the same step.
  open = () => {
    this.#views += 1
    return () => {
      this.#views -= 1
      setTimeout(() => {
        if (this.#views) return
        this.labelDraft.clear()
        if (this.current) this.remove()
      })
    }
  }

  // The die layer mounts while the die is thrown; the log gets the value as soon as the die settles
  start = (value: Throw) => {
    if (this.busy) return
    gameTable.startThrow()
    this.#reported = false
    this.current = value
    this.labelDraft.clear()
  }

  record = async (value: number) => {
    const thrown = this.current
    if (!thrown || this.#reported) return
    this.#reported = true
    this.#recording = true
    const { label, requestId, hidden } = thrown
    try {
      if (hidden) await gameTable.recordHiddenRoll(value, label)
      else await gameTable.recordRoll(value, label, requestId)
    } finally {
      this.#recording = false
    }
  }

  // The die layer has left the page. A die in the air falls again in the view that comes instead, a landed one is done.
  leaveLayer = () => {
    if (this.current && this.#reported) this.remove()
  }

  remove = () => {
    this.current = null
    gameTable.endThrow()
  }
}

export const ownRoll = new OwnRoll()
