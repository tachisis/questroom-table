import { formatSceneDate, pluralize } from '../table/format.ts'

const timeFormat = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' })

// 21:44
export function formatTime(value: string): string {
  return timeFormat.format(new Date(value))
}

// In the list: «21:44» today, «вчера», then «11 дек»
export function formatThreadTime(value: string): string {
  const day = formatSceneDate(value)
  return day === 'сегодня' ? formatTime(value) : day
}

export function formatNewMessages(count: number): string {
  return pluralize(count, ['новое сообщение', 'новых сообщения', 'новых сообщений'])
}
