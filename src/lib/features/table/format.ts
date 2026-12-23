const clockFormat = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
const dayFormat = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long' })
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

// Between messages and rolls: «Сегодня», «Вчера», «11 декабря»
export function formatDay(value: string, now = new Date()): string {
  const day = formatSceneDate(value, now)
  if (day === 'сегодня') return 'Сегодня'
  if (day === 'вчера') return 'Вчера'
  return dayFormat.format(new Date(value))
}

// Under the latest roll: «21:42:08» today, then only the day, «вчера» or «11 дек»: both do not fit, the log has the time
export function formatRollTime(value: string, now = new Date()): string {
  const day = formatSceneDate(value, now)
  return day === 'сегодня' ? formatClock(value) : day
}

// «Менталка 6» for a stat, only the words otherwise, empty without a label
export function formatRollLabel({ label, stat_value }: { label: string | null; stat_value: number | null }): string {
  return [label, stat_value].filter((part) => part !== null && part !== undefined).join(' ')
}

// Newest first, as the log shows them: one group per calendar day
export function groupByDay<T extends { created_at: string }>(
  items: T[],
  now = new Date(),
): { day: string; items: T[] }[] {
  const groups: { day: string; items: T[] }[] = []
  for (const item of items) {
    const day = formatDay(item.created_at, now)
    const last = groups.at(-1)
    if (last?.day === day) last.items.push(item)
    else groups.push({ day, items: [item] })
  }
  return groups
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
