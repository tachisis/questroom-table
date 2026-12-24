import { test, expect } from '@playwright/test'
import { formatDelta, summarizeStatChanges } from '../src/lib/features/table/stat-changes.ts'

// No browser: how single changes add up to what the player reads
const at = (seconds: number, stat: 'sleep' | 'mental', delta: number, reason = '') => ({
  id: `${stat}-${seconds}`,
  stat,
  delta,
  reason,
  created_at: new Date(1_800_000_000_000 + seconds * 1000).toISOString(),
})

test('клики подряд складываются, причина берётся последняя, старые изменения не попадают', () => {
  expect(
    summarizeStatChanges([
      at(0, 'mental', -5, 'старая'),
      at(60, 'mental', -1, 'первая'),
      at(62, 'sleep', 1),
      at(70, 'mental', -1, 'вторая'),
      at(72, 'mental', -1),
    ]),
  ).toEqual([
    { stat: 'mental', delta: -3, reason: 'вторая', reasonId: 'mental-70' },
    { stat: 'sleep', delta: 1, reason: '', reasonId: 'sleep-62' },
  ])
})

test('показатель, который вернулся к прежнему значению, не считается изменённым', () => {
  expect(summarizeStatChanges([at(0, 'sleep', -2), at(3, 'sleep', 2)])).toEqual([])
  expect(summarizeStatChanges([])).toEqual([])
})

test('шаг в другую сторону с новой причиной считается заново, а исправление промаха — нет', () => {
  // Added without words, then taken away with them: the player reads the taking away
  expect(summarizeStatChanges([at(0, 'sleep', 4), at(12, 'sleep', -2, 'причина')])).toEqual([
    { stat: 'sleep', delta: -2, reason: 'причина', reasonId: 'sleep-12' },
  ])
  expect(
    summarizeStatChanges([at(0, 'sleep', 2), at(3, 'sleep', -1, 'причина'), at(4, 'sleep', -1, 'причина')]),
  ).toEqual([{ stat: 'sleep', delta: -2, reason: 'причина', reasonId: 'sleep-4' }])
  // The same words: one click too many, taken back
  expect(summarizeStatChanges([at(0, 'sleep', -3, 'причина'), at(2, 'sleep', 1, 'причина')])).toEqual([
    { stat: 'sleep', delta: -2, reason: 'причина', reasonId: 'sleep-2' },
  ])
  // The same direction goes on adding up
  expect(summarizeStatChanges([at(0, 'mental', -1), at(2, 'mental', -1, 'причина')])).toEqual([
    { stat: 'mental', delta: -2, reason: 'причина', reasonId: 'mental-2' },
  ])
})

test('минус в изменении типографский', () => {
  expect([formatDelta(2), formatDelta(-2)]).toEqual(['+2', '−2'])
})
