import type { StatChange, StatKey } from '../../repositories/game-table.ts'

// Clicks that follow each other this closely belong to one series: two times −1 read as «Менталка −2»
const SAME_CHANGE_MS = 15_000

export interface StatChangeSummary {
  stat: StatKey
  delta: number
  reason: string
  // The change that brought the reason: closing the reason closes it until another one comes
  reasonId: string
}

// What the player reads for every stat that moved in the last series: the latest steps in one direction.
// A step back ends the sum, so that «3 → 10» is +7 whatever the master did before. changes: oldest first,
// as the server returns them.
export function summarizeStatChanges(
  changes: Pick<StatChange, 'id' | 'stat' | 'delta' | 'reason' | 'created_at'>[],
): StatChangeSummary[] {
  const summary = new Map<StatKey, StatChangeSummary>()
  const complete = new Set<StatKey>()
  let next: number | null = null
  for (const change of [...changes].reverse()) {
    const time = Date.parse(change.created_at)
    if (next !== null && next - time > SAME_CHANGE_MS) break
    next = time
    if (complete.has(change.stat)) continue
    const entry = summary.get(change.stat)
    // Going back in time: the first reason met is the latest one
    if (!entry) {
      const { id, stat, delta, reason } = change
      summary.set(stat, { stat, delta, reason, reasonId: id })
    } else if (Math.sign(change.delta) === Math.sign(entry.delta)) {
      entry.delta += change.delta
      if (!entry.reason && change.reason) {
        entry.reason = change.reason
        entry.reasonId = change.id
      }
    } else complete.add(change.stat)
  }
  return [...summary.values()]
}

// +2, −1 with a real minus sign
export function formatDelta(delta: number): string {
  return delta > 0 ? `+${delta}` : `−${-delta}`
}
