<script lang="ts">
  // The player's view on a small screen: a still background and one column without the header and the ticker.
  // Rules: docs/smartphone.md
  import type { Snippet } from 'svelte'
  import ConnectionLostOverlay from './ConnectionLostOverlay.svelte'

  interface Props {
    connectionLost: boolean
    onretry: () => Promise<void>
    children?: Snippet
  }

  let { connectionLost, onretry, children }: Props = $props()

  // The part of the page above the on-screen keyboard: Safari and Chrome shrink only the visual viewport and
  // leave dvh as it was. Not while the page is zoomed: then the visual viewport is just a piece of it.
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
</script>

<main
  class="app compact-layout"
  data-testid="compact-layout"
  style:height={visible && `${visible.height}px`}
  style:top={visible && `${visible.top}px`}
>
  <div class="scene-image" aria-hidden="true"></div>
  <div class="scene-layer vignette" aria-hidden="true"></div>
  <div class="compact-layout-content" inert={connectionLost}>
    {@render children?.()}
  </div>
  {#if connectionLost}<ConnectionLostOverlay {onretry} />{/if}
</main>

<style>
  .compact-layout {
    position: fixed;
    top: 0;
    left: 0;
    min-width: 0;
    height: 100dvh;
    min-height: 0;

    :global(.scene-image) {
      inset: 0;
      animation: none;
      will-change: auto;
    }
  }

  .compact-layout-content {
    position: relative;
    z-index: 3;
    width: 100%;
    max-width: 560px;
    height: 100%;
    margin: 0 auto;
    container: compact-view / size;
  }

  /* «Pull to refresh» would reload the page together with a draft and a die in the air */
  :global(html:has(.compact-layout)) {
    overscroll-behavior: none;
  }
</style>
