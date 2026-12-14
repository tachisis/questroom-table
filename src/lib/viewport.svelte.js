// Smallest supported window; below it every screen is replaced by a stub (state 8)
export const MIN_W = 1280
export const MIN_H = 720

export const viewport = $state({ w: window.innerWidth, h: window.innerHeight })

window.addEventListener('resize', () => {
  viewport.w = window.innerWidth
  viewport.h = window.innerHeight
})

export const isWindowTooSmall = () => viewport.w < MIN_W || viewport.h < MIN_H
