import { AppError } from '../../supabase/errors.ts'
import { ImageProcessingError } from '../scene-editor/image-processing.ts'

export function describeError(error: unknown): string {
  console.error(error)
  if (error instanceof ImageProcessingError) return error.message
  if (!(error instanceof AppError)) return 'Не получилось. Попробуй ещё раз.'
  if (error.kind === 'network') return 'Не сохранилось: нет связи. Правки на месте, попробуй ещё раз.'
  if (error.kind === 'forbidden') return 'Не сохранилось: нет доступа. Войди заново и попробуй ещё раз.'
  return error.message
}

// Shown when the new file is in place but the previous one stayed in Storage
export const OLD_FILE_WARNING = 'Сохранено, но старый файл остался в хранилище.'
