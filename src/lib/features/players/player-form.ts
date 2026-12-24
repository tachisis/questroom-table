import { AppError } from '../../supabase/errors.ts'

export const MAX_PLAYERS = 8
export const MAX_NAME_LENGTH = 10
export const MIN_PASSWORD_LENGTH = 12
const MAX_ICON_BYTES = 10 * 1024

export const NAME_TAKEN = 'Игрок с таким именем уже есть.'
export const NAME_REMOVED = 'Это имя у игрока, убранного из игры. Верни его или выбери другое имя.'
export const PASSWORD_SHORT = 'Пароль слишком короткий. Нужно не меньше 12 символов.'

// What the database and the Edge Function answer, by code
const REFUSALS: Record<string, string> = {
  PLAYER_NAME_TAKEN: NAME_TAKEN,
  PLAYER_NAME_REMOVED: NAME_REMOVED,
  PLAYERS_FULL: 'За столом уже восемь игроков.',
  PLAYER_ICON_TAKEN: 'Эту иконку уже выбрали. Возьми другую.',
  PLAYER_NOT_FOUND: 'Этого игрока уже нет в игре. Закрой панель и посмотри список.',
  PLAYER_NOT_BLOCKED: 'Игрок убран, данные для него закрыты. Осталось закрыть сам вход: нажми «Закончить».',
  PLAYER_SESSIONS_OPEN:
    'Пароль уже новый, но на своих устройствах игрок ещё не вышел. Нажми «Сменить пароль» ещё раз, чтобы закончить.',
  PASSWORD_SHORT,
  PASSWORD_LONG: 'Пароль слишком длинный. Хватит и 12 символов.',
  PASSWORD_WEAK: 'Пароль слишком простой. Придумай другой или сгенерируй.',
}

export function describePlayerError(error: unknown): string {
  if (error instanceof AppError) {
    if (Object.hasOwn(REFUSALS, error.message)) return REFUSALS[error.message]
    if (error.kind === 'network') return 'Нет связи с сервером. Проверь интернет и попробуй ещё раз.'
    if (error.kind === 'forbidden') return 'Нет доступа. Войди заново и попробуй ещё раз.'
  }
  return 'Сервер ответил ошибкой. Попробуй ещё раз.'
}

// The rule of the database: names that differ only in case or in «е» and «ё» are the same
const normalizeName = (name: string) => name.trim().toLocaleLowerCase('ru').replaceAll('ё', 'е')

export function findNameProblem(name: string, others: { name: string; archivedAt: string | null }[]): string {
  const normalized = normalizeName(name)
  if (!normalized) return ''
  if (normalized === 'мастер' || normalized === 'аноним') return NAME_TAKEN
  const owner = others.find((player) => normalizeName(player.name) === normalized)
  if (!owner) return ''
  return owner.archivedAt ? NAME_REMOVED : NAME_TAKEN
}

// 16 random characters in groups of four, without look-alikes. The alphabet has 32, so every byte maps evenly.
export function generatePassword(): string {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz023456789'
  const characters = Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => alphabet[byte % alphabet.length])
  return characters.join('').replace(/.{4}(?=.)/g, '$&-')
}

export class IconFileError extends Error {}

// The text to store. Only the shape matters: ProfileIcon paints it in one color.
export async function readIconFile(file: File): Promise<string> {
  const tooBig = 'Файл больше 10 КБ. Упрости иконку или выбери другую.'
  if (file.size > MAX_ICON_BYTES) throw new IconFileError(tooBig)
  const parsed = new DOMParser().parseFromString(await file.text(), 'image/svg+xml')
  const root = parsed.documentElement
  if (
    root.nodeName !== 'svg' ||
    root.namespaceURI !== 'http://www.w3.org/2000/svg' ||
    parsed.querySelector('parsererror')
  )
    throw new IconFileError('Это не SVG. Выбери файл в формате SVG.')
  // Without the prolog and comments around the root
  const text = new XMLSerializer().serializeToString(root)
  if (new Blob([text]).size > MAX_ICON_BYTES) throw new IconFileError(tooBig)
  return text
}
