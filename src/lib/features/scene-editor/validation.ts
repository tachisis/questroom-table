export interface NpcStats {
  sleep: number
  hunger: number
  physical: number
  mental: number
}

export function isValidNpcStat(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 10
}

export function areNpcStatsValid(stats: NpcStats): boolean {
  return (
    isValidNpcStat(stats.sleep) &&
    isValidNpcStat(stats.hunger) &&
    isValidNpcStat(stats.physical) &&
    isValidNpcStat(stats.mental)
  )
}
