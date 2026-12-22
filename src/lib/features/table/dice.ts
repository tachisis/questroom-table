// A fair d20 without the 3D die: for reduced motion, and when WebGL or the physics fail.
export function fairD20(): number {
  const values = new Uint32Array(1)
  // Rejection sampling keeps every face equally likely
  const limit = Math.floor(0x1_0000_0000 / 20) * 20
  do crypto.getRandomValues(values)
  while (values[0] >= limit)
  return (values[0] % 20) + 1
}

export type RollMark = 'failure' | 'success'

// The two rolls everyone at the table notices; the master decides what they mean
export function rollMark(value: number): RollMark | undefined {
  if (value === 1) return 'failure'
  if (value === 20) return 'success'
}

export const ROLL_MARK_LABELS: Record<RollMark, string> = {
  failure: 'критический провал',
  success: 'критический успех',
}

export function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}
