<script lang="ts">
  // The player's view on a small screen: a still background and one column without the header and the ticker.
  // Rules: docs/smartphone.md
  import type { Snippet } from 'svelte'
  import { useVisibleArea } from '../viewport/visible-area.svelte.ts'
  import ConnectionStrip from '../ui/ConnectionStrip.svelte'

  interface Props {
    // The connection is lost: the view stays, and this line stands over it
    connectionNotice?: string
    children?: Snippet
  }

  let { connectionNotice, children }: Props = $props()

  const visible = useVisibleArea()
</script>

<main
  class="app compact-layout"
  data-testid="compact-layout"
  style:height={visible.current && `calc(${visible.current.height}px - var(--view-as-height))`}
  style:top={visible.current && `${visible.current.top}px`}
>
  <div class="scene-image" aria-hidden="true"></div>
  <div class="scene-layer vignette" aria-hidden="true"></div>
  {#if connectionNotice}
    <div class="compact-layout-notice"><ConnectionStrip wrap text={connectionNotice} /></div>
  {/if}
  <div class="compact-layout-content">
    {@render children?.()}
  </div>
</main>

<style>
  .compact-layout {
    position: fixed;
    top: 0;
    left: 0;
    display: flex;
    flex-direction: column;
    min-width: 0;
    height: calc(100dvh - var(--view-as-height));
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
    min-height: 0;
    flex: 1;
    margin: 0 auto;
    container: compact-view / size;
  }

  .compact-layout-notice {
    position: relative;
    z-index: 3;
    width: 100%;
    max-width: 560px;
    flex: none;
    margin: 0 auto;
  }

  /* «Pull to refresh» would reload the page together with a draft and a die in the air */
  :global(html:has(.compact-layout)) {
    overscroll-behavior: none;
  }
</style>
