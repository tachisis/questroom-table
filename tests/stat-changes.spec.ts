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

test('складываются только последние шаги в одну сторону: шаг назад начинает счёт заново', () => {
  // Up and down several times and then from 3 to 10: the player reads +7
  expect(
    summarizeStatChanges([at(0, 'sleep', -2), at(5, 'sleep', 4), at(10, 'sleep', -5), at(19, 'sleep', 7)]),
  ).toEqual([{ stat: 'sleep', delta: 7, reason: '', reasonId: 'sleep-19' }])
  // Added, then taken away: the taking away
  expect(
    summarizeStatChanges([at(0, 'sleep', 4), at(3, 'sleep', -1, 'причина'), at(4, 'sleep', -1, 'причина')]),
  ).toEqual([{ stat: 'sleep', delta: -2, reason: 'причина', reasonId: 'sleep-4' }])
  // The reason of the way up does not stick to the way down
  expect(summarizeStatChanges([at(0, 'sleep', 2, 'причина'), at(3, 'sleep', -2)])).toEqual([
    { stat: 'sleep', delta: -2, reason: '', reasonId: 'sleep-3' },
  ])
  expect(summarizeStatChanges([])).toEqual([])
})

test('минус в изменении типографский', () => {
  expect([formatDelta(2), formatDelta(-2)]).toEqual(['+2', '−2'])
})
