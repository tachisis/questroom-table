// The part of the page above the on-screen keyboard: Safari and Chrome shrink only the visual viewport and
// leave dvh as it was. Null while the page is zoomed: then the visual viewport is just a piece of it.
// Call it while the component initialises.
export function useVisibleArea() {
  let visible = $state<{ top: number; height: number } | null>(null)

  $effect(() => {
    const view = window.visualViewport
    if (!view) return
    const measure = () => {
      visible = Math.abs(view.scale - 1) < 0.01 ? { top: view.offsetTop, height: view.height } : null
    }
    measure()
    view.addEventListener('resize', measure)
    view.addEventListener('scroll', measure)
    return () => {
      view.removeEventListener('resize', measure)
      view.removeEventListener('scroll', measure)
    }
  })

  return {
    get current() {
      return visible
    },
  }
}
