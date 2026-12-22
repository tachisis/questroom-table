import type { PhoneParty } from '../../repositories/phone.ts'
import { profiles } from '../../stores/profiles.svelte.ts'

// An NPC that is not in the player's phone book
export const UNKNOWN_NAME = 'Неизвестный'

// 'player:player_1' → «Игрок 1»
export function playerNick(key: string): string {
  return profiles.nameOf(key.replace('player:', ''))
}

export function partyName(party: PhoneParty): string {
  if (party.kind === 'anon') return 'Аноним'
  // The master also sees who hides behind the number: «Неизвестный [Имя NPC]»
  if (party.kind === 'unknown') return (party.name || UNKNOWN_NAME) + (party.real_name ? ` [${party.real_name}]` : '')
  return party.name || playerNick(party.key)
}

export function partyLetter(party: PhoneParty): string {
  return party.kind === 'unknown' && !party.name ? '?' : partyName(party).slice(0, 1)
}

// The master's phone holds conversations of the anonym and every NPC. The master writes as them: «Аноним → Игрок 1»
export function conversationTitle(self: PhoneParty, peer: PhoneParty): string {
  return `${partyName(self)} → ${playerNick(peer.key)}`
}

// The notification is always about a player's message, so its arrow goes the other way: «Игрок 1 → Аноним»
export function incomingTitle(self: PhoneParty, peer: PhoneParty): string {
  return `${playerNick(peer.key)} → ${partyName(self)}`
}
