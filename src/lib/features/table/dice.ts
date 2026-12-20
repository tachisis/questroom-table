// A fair d20 without the 3D die: for reduced motion, and when WebGL or the physics fail.
export function fairD20(): number {
  const values = new Uint32Array(1)
  // Rejection sampling keeps every face equally likely
  const limit = Math.floor(0x1_0000_0000 / 20) * 20
  do crypto.getRandomValues(values)
  while (values[0] >= limit)
  return (values[0] % 20) + 1
}

export function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}
