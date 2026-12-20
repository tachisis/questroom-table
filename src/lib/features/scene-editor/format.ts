// Russian plurals, dates and status names for the scene editor

/** forms: [one, few, many] — «карта», «карты», «карт» */
export function pluralize(count: number, forms: [string, string, string]) {
  const tens = Math.abs(count) % 100
  const units = tens % 10
  if (tens > 10 && tens < 20) return forms[2]
  if (units === 1) return forms[0]
  if (units >= 2 && units <= 4) return forms[1]
  return forms[2]
}

export function countLabel(count: number, forms: [string, string, string]) {
  return `${count} ${pluralize(count, forms)}`
}

const DAY_MS = 24 * 60 * 60 * 1000

/** «сейчас», «12 мин», «3 ч», «вчера», «4 дн», then a date: «12 дек» */
export function formatRelativeTime(iso: string | null | undefined, now = Date.now()) {
  if (!iso) return ''
  const time = new Date(iso).getTime()
  if (Number.isNaN(time)) return ''
  const minutes = Math.floor((now - time) / 60_000)
  if (minutes < 1) return 'сейчас'
  if (minutes < 60) return `${minutes} мин`
  const startOfToday = new Date(now).setHours(0, 0, 0, 0)
  if (time >= startOfToday) return `${Math.floor(minutes / 60)} ч`
  if (time >= startOfToday - DAY_MS) return 'вчера'
  const days = Math.ceil((startOfToday - time) / DAY_MS)
  if (days < 7) return `${days} дн`
  return formatShortDate(iso)
}

/** «12 дек» */
export function formatShortDate(iso: string | null | undefined) {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }).replace('.', '')
}

/** «12 декабря, 21:40» */
export function formatLongDate(iso: string | null | undefined) {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const day = date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })
  const time = date.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })
  return `${day}, ${time}`
}

/** «21:40» */
export function formatClock(date: Date) {
  return date.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })
}

export const SCENE_STATUS_LABELS = {
  ready: 'готова',
  active: 'на столе',
  completed: 'завершена',
} as const
