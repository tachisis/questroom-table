const clockFormat = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
const dayMonthFormat = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' })

// 21:42:08
export function formatClock(value: string | Date): string {
  return clockFormat.format(typeof value === 'string' ? new Date(value) : value)
}

// «сегодня», «вчера», «11 дек»
export function formatSceneDate(value: string, now = new Date()): string {
  const date = new Date(value)
  const startOfDay = (day: Date) => new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime()
  const days = Math.round((startOfDay(now) - startOfDay(date)) / 86_400_000)
  if (days === 0) return 'сегодня'
  if (days === 1) return 'вчера'
  return dayMonthFormat.format(date).replace('.', '')
}

// pluralize(3, ['карта', 'карты', 'карт']) → «3 карты»
export function pluralize(count: number, [one, few, many]: [string, string, string]): string {
  const tens = count % 100
  const units = count % 10
  const word = tens >= 11 && tens <= 14 ? many : units === 1 ? one : units >= 2 && units <= 4 ? few : many
  return `${count} ${word}`
}

// «Локация 1 · 3 карты · 5 фото · 2 NPC»
export function formatSceneMeta(location: string, maps: number, photos: number, npcs: number): string {
  return [location, pluralize(maps, ['карта', 'карты', 'карт']), `${photos} фото`, npcs ? `${npcs} NPC` : 'без NPC']
    .filter(Boolean)
    .join(' · ')
}
