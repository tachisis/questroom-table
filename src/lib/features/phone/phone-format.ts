import { NAMES } from '../../auth/profiles.ts'
import type { PhoneParty } from '../../repositories/phone.ts'
import { formatSceneDate, pluralize } from '../table/format.ts'

const timeFormat = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' })
const dayFormat = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long' })

// An NPC that is not in the player's phone book
export const UNKNOWN_NAME = 'Неизвестный'

// 'player:den' → «Дэн»
export function playerNick(key: string): string {
  return NAMES[key.replace('player:', '')] ?? ''
}

export function partyName(party: PhoneParty): string {
  if (party.kind === 'anon') return 'Аноним'
  // The master also sees who hides behind the number: «Неизвестный [Дино]»
  if (party.kind === 'unknown') return (party.name || UNKNOWN_NAME) + (party.real_name ? ` [${party.real_name}]` : '')
  return party.name || playerNick(party.key)
}

export function partyLetter(party: PhoneParty): string {
  return party.kind === 'unknown' && !party.name ? '?' : partyName(party).slice(0, 1)
}

// The master's phone holds conversations of the anonym and every NPC. The master writes as them: «Аноним → Дэн»
export function conversationTitle(self: PhoneParty, peer: PhoneParty): string {
  return `${partyName(self)} → ${playerNick(peer.key)}`
}

// The notification is always about a player's message, so its arrow goes the other way: «Дэн → Аноним»
export function incomingTitle(self: PhoneParty, peer: PhoneParty): string {
  return `${playerNick(peer.key)} → ${partyName(self)}`
}

// 21:44
export function formatTime(value: string): string {
  return timeFormat.format(new Date(value))
}

// In the list: «21:44» today, «вчера», then «11 дек»
export function formatThreadTime(value: string): string {
  const day = formatSceneDate(value)
  return day === 'сегодня' ? formatTime(value) : day
}

// Between messages: «Сегодня», «Вчера», «11 декабря»
export function formatDay(value: string): string {
  const day = formatSceneDate(value)
  if (day === 'сегодня') return 'Сегодня'
  if (day === 'вчера') return 'Вчера'
  return dayFormat.format(new Date(value))
}

export function formatNewMessages(count: number): string {
  return pluralize(count, ['новое сообщение', 'новых сообщения', 'новых сообщений'])
}
