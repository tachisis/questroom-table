// The d20 throw. The 3D die will be added later: it plays the fall and resolves with the face it landed on.
// Until then the throw resolves at once with a fair random value.
export async function throwD20(): Promise<number> {
  const values = new Uint32Array(1)
  // Rejection sampling keeps every face equally likely
  const limit = Math.floor(0x1_0000_0000 / 20) * 20
  do crypto.getRandomValues(values)
  while (values[0] >= limit)
  return (values[0] % 20) + 1
}
