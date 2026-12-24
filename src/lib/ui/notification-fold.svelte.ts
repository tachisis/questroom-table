// A card in the corner folds into an icon after a while, so that it does not cover the section; something new brings
// the card back. Create it while a component is being set up.
const FOLD_AFTER_MS = 8000

export class NotificationFold {
  #foldedIds = $state.raw<string[]>([])
  // The pointer or the focus is on the card: it must not fold under the hand
  held = $state(false)
  #isPageVisible = $state(document.visibilityState === 'visible')
  // ids: what the card tells about, the newest last. visible: the card or its icon is on the page.
  #ids: () => string[]
  folded = $derived.by(() => this.#ids().every((id) => this.#foldedIds.includes(id)))

  constructor(ids: () => string[], visible: () => boolean) {
    this.#ids = ids
    const newest = $derived(ids().at(-1))
    const cardShown = $derived(visible() && !this.folded)

    $effect(() => {
      const update = () => (this.#isPageVisible = document.visibilityState === 'visible')
      document.addEventListener('visibilitychange', update)
      return () => document.removeEventListener('visibilitychange', update)
    })

    // The countdown starts over with something new and waits while the card is in use or the browser tab is hidden
    $effect(() => {
      void newest
      if (!cardShown || this.held || !this.#isPageVisible) return
      const timer = setTimeout(() => (this.#foldedIds = ids()), FOLD_AFTER_MS)
      return () => clearTimeout(timer)
    })

    // A removed card sends no mouseleave
    $effect(() => {
      if (!cardShown) this.held = false
    })
  }
}
