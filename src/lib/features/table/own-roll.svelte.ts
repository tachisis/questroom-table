// The participant's own roll: its label, and the throw from the press of the button until the die leaves the table
// (docs/rolls.md). One for the page: the table and the smartphone view (docs/smartphone.md) replace each other when the
// window changes its size, and the typed label and a die in the air must survive that.
import { GAME } from '../../../game/game.ts'
import type { RollLabel, RollRequest, StatKey } from '../../repositories/game-table.ts'
import { gameTable, type LogRoll } from '../../stores/game-table.svelte.ts'
import { fairD20 } from './dice.ts'

// What the die is thrown for; fixed at the moment of the throw
export interface Throw {
  label: RollLabel | null
  requestId: string | null
  hidden: boolean
  value: number
  // What the log already had: anything newer from this participant is the result of the die still in the air
  knownRollIds: ReadonlySet<string>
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
  #landed = $state(false)
  #views = 0

  // The result is not known yet: the die is in the air or its value is being recorded
  get rolling() {
    return this.#recording || this.#inTheAir
  }

  get #inTheAir() {
    return this.current !== null && !this.#landed
  }

  // The roll is written down before its die lands: until then the log must not give the result away
  isFalling = (roll: LogRoll, profileId: string) =>
    this.#inTheAir && roll.profile_id === profileId && !this.current?.knownRollIds.has(roll.id)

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

  // For the master's request, or else with the label the participant has chosen
  start = (request: RollRequest | undefined, hidden = false) => {
    if (this.busy) return
    gameTable.startThrow()
    this.#landed = false
    this.current = {
      label: request ? { text: request.label, stat: request.stat as RollLabel['stat'] } : this.labelDraft.label,
      requestId: request?.id ?? null,
      hidden,
      value: fairD20(),
      knownRollIds: new Set(gameTable.rollLog.map((roll) => roll.id)),
    }
    this.labelDraft.clear()
    void this.#record(this.current)
  }

  // At once, not when the die lands: the dice of the others fall at the same time as this one
  #record = async (thrown: Throw) => {
    this.#recording = true
    const { value, label, requestId, hidden } = thrown
    try {
      const saved = hidden
        ? await gameTable.recordHiddenRoll(value, label)
        : await gameTable.recordRoll(value, label, requestId)
      // The table shows the error. A die that does not count goes away, also when it has landed before a late answer
      if (!saved && this.current === thrown) this.remove()
    } finally {
      this.#recording = false
    }
  }

  land = () => {
    this.#landed = true
  }

  // The die layer has left the page. A die in the air falls again in the view that comes instead, a landed one is done.
  leaveLayer = () => {
    if (this.current && this.#landed) this.remove()
  }

  remove = () => {
    this.current = null
    gameTable.endThrow()
  }
}

export const ownRoll = new OwnRoll()
