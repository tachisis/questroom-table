import type { StatChange, StatKey } from '../../repositories/game-table.ts'

// Clicks that follow each other this closely are one change for the player: «Менталка −2», not two times −1
const SAME_CHANGE_MS = 15_000

export interface StatChangeSummary {
  stat: StatKey
  delta: number
  reason: string
}

// The latest change of every stat that moved in the last series. changes: oldest first, as the server returns them.
export function summarizeStatChanges(
  changes: Pick<StatChange, 'stat' | 'delta' | 'reason' | 'created_at'>[],
): StatChangeSummary[] {
  const summary = new Map<StatKey, StatChangeSummary>()
  let next: number | null = null
  for (const change of [...changes].reverse()) {
    const time = Date.parse(change.created_at)
    if (next !== null && next - time > SAME_CHANGE_MS) break
    next = time
    const entry = summary.get(change.stat)
    // Going back in time: the first reason met is the latest one
    if (entry) {
      entry.delta += change.delta
      entry.reason ||= change.reason
    } else summary.set(change.stat, { stat: change.stat, delta: change.delta, reason: change.reason })
  }
  // 5 → 3 → 5 is not a change
  return [...summary.values()].filter((entry) => entry.delta !== 0)
}

// +2, −1 with a real minus sign
export function formatDelta(delta: number): string {
  return delta > 0 ? `+${delta}` : `−${-delta}`
}
