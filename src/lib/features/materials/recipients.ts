import type { Handout } from '../../repositories/handouts.ts'
import type { ProfileId } from '../../repositories/profiles.ts'
import { profiles } from '../../stores/profiles.svelte.ts'

// Names in the common order. A removed player is not named: the access waits for the return.
export const activeOnly = (ids: ProfileId[]) => profiles.playerIds.filter((id) => ids.includes(id))
const namesOf = (ids: ProfileId[]) => ids.map((id) => profiles.nameOf(id)).join(', ')

export function describeReaders({ readers, owner }: Handout): string {
  const active = activeOnly(readers)
  if (active.length) return active.length === profiles.playerIds.length ? 'Видят все' : `Видят: ${namesOf(active)}`
  return owner ? 'Остальным не открыта' : 'Скрыта от игроков'
}

export const describeOwner = (owner: ProfileId | null) =>
  owner ? `У кого: ${profiles.nameOf(owner)}` : 'Ни у кого не лежит'

// «Видят: Игрок 2»: whom the owner shows it to
export const describeViewers = (handout: Handout) => `Видят: ${namesOf(activeOnly(handout.viewers))}`

// What the master knows of a handout: who has it, who reads it, whom the owner shows it to
export function masterTags(handout: Handout): string[] {
  const viewers = activeOnly(handout.viewers)
  return [
    ...(handout.owner ? [describeOwner(handout.owner)] : []),
    ...(activeOnly(handout.readers).length ? [describeReaders(handout)] : []),
    ...(viewers.length ? [`${viewers.length > 1 ? 'Смотрят' : 'Смотрит'}: ${namesOf(viewers)}`] : []),
  ]
}

// Why the player has it, when it is not simply open
export function playerTag(handout: Handout, self: ProfileId): string {
  if (handout.owner === self) return 'У тебя'
  return handout.owner && handout.viewers.includes(self) ? `Показывает ${profiles.nameOf(handout.owner)}` : ''
}
