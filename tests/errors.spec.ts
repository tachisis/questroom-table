// toAppError, toSceneEditorError and NPC stats validation rules without a browser. Rules: docs/architecture.md
import { test, expect } from '@playwright/test'
import { AuthApiError, AuthRetryableFetchError, PostgrestError } from '@supabase/supabase-js'
import { AppError, toAppError } from '../src/lib/supabase/errors.ts'
import { toSceneEditorError } from '../src/lib/repositories/scene-editor.ts'
import { areNpcStatsValid, isValidNpcStat } from '../src/lib/features/scene-editor/validation.ts'

const postgrest = (code: string, message = code) => new PostgrestError({ message, details: '', hint: '', code })

const cases: [string, unknown, number | undefined, AppError['kind']][] = [
  ['auth: retryable fetch error', new AuthRetryableFetchError('Failed to fetch', 0), undefined, 'network'],
  ['postgrest: status 0, request never reached the server', postgrest(''), 0, 'network'],
  ['auth: 5xx, server is down', new AuthApiError('Bad gateway', 502, undefined), undefined, 'network'],
  ['postgrest: other 4xx', postgrest('PGRST100'), 400, 'server'],
  [
    'auth: invalid credentials',
    new AuthApiError('Invalid', 400, 'invalid_credentials'),
    undefined,
    'invalid-credentials',
  ],
  ['auth: the player is removed', new AuthApiError('User is banned', 400, 'user_banned'), undefined, 'not-found'],
  ['auth: 429', new AuthApiError('Too many', 429, 'over_request_rate_limit'), undefined, 'rate-limit'],
  ['postgrest: 42501', postgrest('42501'), 403, 'forbidden'],
  ['postgrest: 401, expired JWT', postgrest('PGRST301'), 401, 'forbidden'],
  ['postgrest: PGRST116', postgrest('PGRST116'), 406, 'not-found'],
  ['plain exception', new TypeError('x is undefined'), undefined, 'unknown'],
]

for (const [name, error, status, kind] of cases) {
  test(`toAppError: ${name} → ${kind}`, () => {
    const appError = toAppError(error, status)
    expect(appError).toBeInstanceOf(AppError)
    expect(appError.kind).toBe(kind)
    expect(appError.cause).toBe(error)
  })
}

test('toAppError keeps an AppError as is', () => {
  const appError = new AppError('forbidden', 'denied')
  expect(toAppError(appError)).toBe(appError)
})

test('toSceneEditorError maps server business rules and CHECK violations without claiming network loss', () => {
  const activeDelete = toSceneEditorError(postgrest('55000', 'An active scene cannot be deleted'), 400)
  expect(activeDelete.kind).toBe('server')
  expect(activeDelete.message).toContain('Активную сцену нельзя удалить')

  const alreadyActive = toSceneEditorError(postgrest('55000', 'Another scene is already active'), 400)
  expect(alreadyActive.kind).toBe('server')
  expect(alreadyActive.message).toContain('уже идёт активная сцена')

  const checkViolation = toSceneEditorError(
    postgrest('23514', 'new row for relation "npcs" violates check constraint "npcs_sleep_check"'),
    400,
  )
  expect(checkViolation.kind).toBe('server')
  expect(checkViolation.message).toContain('от 1 до 10')

  const notFound = toSceneEditorError(
    postgrest('PGRST116', 'JSON object requested, multiple (or no) rows returned'),
    406,
  )
  expect(notFound.kind).toBe('not-found')
  expect(notFound.message).toContain('Запись не найдена')

  const network = toSceneEditorError(postgrest('', 'Gateway timeout'), 502)
  expect(network.kind).toBe('network')
})

test('NPC stat validation accepts only integers 1..10', () => {
  expect(isValidNpcStat(1)).toBe(true)
  expect(isValidNpcStat(10)).toBe(true)
  expect(isValidNpcStat(0)).toBe(false)
  expect(isValidNpcStat(11)).toBe(false)
  expect(isValidNpcStat(2.5)).toBe(false)
  expect(isValidNpcStat(null)).toBe(false)
  expect(isValidNpcStat(undefined)).toBe(false)
  expect(isValidNpcStat(Number.NaN)).toBe(false)

  expect(areNpcStatsValid({ sleep: 10, hunger: 5, physical: 1, mental: 8 })).toBe(true)
  expect(areNpcStatsValid({ sleep: 0, hunger: 5, physical: 1, mental: 8 })).toBe(false)
  expect(areNpcStatsValid({ sleep: 10, hunger: 2.5, physical: 1, mental: 8 })).toBe(false)
})
