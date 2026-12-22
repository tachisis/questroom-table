import { formatSceneDate, pluralize } from '../table/format.ts'

const timeFormat = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' })
const dayFormat = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long' })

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
