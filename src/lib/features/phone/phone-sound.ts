// The double beep of a new message, from ping() of questroom-game. Browsers allow sound only after a gesture:
// the context is created on the first one, until then messages arrive silently.
let context: AudioContext | null = null

function unlockSound() {
  context ??= new AudioContext()
  if (context.state !== 'running') void context.resume().catch(() => {})
}

export function initPhoneSound() {
  const events = ['pointerdown', 'keydown'] as const
  for (const event of events) window.addEventListener(event, unlockSound, { capture: true, passive: true })
  return () => {
    for (const event of events) window.removeEventListener(event, unlockSound, { capture: true })
  }
}

export function playPhoneSound() {
  if (context?.state !== 'running') return
  const { currentTime, destination } = context
  for (const [index, frequency] of [880, 1320].entries()) {
    const start = currentTime + index * 0.12
    const oscillator = context.createOscillator()
    const gain = context.createGain()
    oscillator.type = 'sine'
    oscillator.frequency.value = frequency
    gain.gain.setValueAtTime(0, start)
    gain.gain.linearRampToValueAtTime(0.1, start + 0.01)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.35)
    oscillator.connect(gain).connect(destination)
    oscillator.start(start)
    oscillator.stop(start + 0.4)
  }
}
