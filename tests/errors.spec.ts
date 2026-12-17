// toAppError rules without a browser. Rules: docs/architecture.md
import { test, expect } from '@playwright/test'
import { AuthApiError, AuthRetryableFetchError, PostgrestError } from '@supabase/supabase-js'
import { AppError, toAppError } from '../src/lib/supabase/errors.ts'

const postgrest = (code: string) => new PostgrestError({ message: code, details: '', hint: '', code })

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
