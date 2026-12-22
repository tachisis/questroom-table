import { NAMES } from '../../auth/profiles.ts'
import type { PhoneParty } from '../../repositories/phone.ts'
import { formatSceneDate, pluralize } from '../table/format.ts'

const timeFormat = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' })
const dayFormat = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long' })

// 'player:den' → «Дэн»
export function playerNick(key: string): string {
  return NAMES[key.replace('player:', '')] ?? ''
}

export function partyName(party: PhoneParty): string {
  if (party.kind === 'anon') return 'Аноним'
  if (party.kind === 'unknown') return 'Отправитель неизвестен'
  return party.name || playerNick(party.key)
}

export function partyLetter(party: PhoneParty): string {
  return party.kind === 'unknown' ? '?' : partyName(party).slice(0, 1)
}

// The master's phone holds conversations of the anonym and every NPC: «Дэн → Василиса Ярцева»
export function conversationTitle(self: PhoneParty, peer: PhoneParty): string {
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
