// The participant's own throw, from the press of the button until the die leaves the table (docs/rolls.md).
// Shared by the table and the compact view; TableDie shows the die and reports the value.
import type { RollLabel } from '../../repositories/game-table.ts'
import { gameTable } from '../../stores/game-table.svelte.ts'

// What the die is thrown for; fixed at the moment of the throw
export interface Throw {
  label: RollLabel | null
  requestId: string | null
  hidden: boolean
}

export class DieThrow {
  // null: no own die on the table
  current = $state<Throw | null>(null)
  private settled = $state(false)

  // The die is in the air: the result is not known yet
  get rolling() {
    return this.current !== null && !this.settled
  }

  // The die layer mounts while the die is thrown; the log gets the value as soon as the die settles
  start = (value: Throw) => {
    if (this.current) return
    gameTable.startThrow()
    this.settled = false
    this.current = value
  }

  record = async (value: number) => {
    if (!this.current) return
    const { label, requestId, hidden } = this.current
    if (hidden) await gameTable.recordHiddenRoll(value, label)
    else await gameTable.recordRoll(value, label, requestId)
    this.settled = true
  }

  remove = () => {
    this.current = null
    gameTable.endThrow()
  }
}
