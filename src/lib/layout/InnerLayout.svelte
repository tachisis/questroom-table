<script lang="ts">
  import type { Snippet } from 'svelte'
  import NewsTicker from '../ui/NewsTicker.svelte'
  import { isWindowTooSmall } from '../viewport/viewport.svelte.ts'
  import InnerHeader from './InnerHeader.svelte'
  import SmallWindowNotice from './SmallWindowNotice.svelte'

  let { onlogout, children }: { onlogout: () => void; children?: Snippet } = $props()
</script>

<main class="app inner-layout" class:is-window-too-small={isWindowTooSmall()}>
  <div class="scene-image" aria-hidden="true"></div>
  <div class="scene-layer vignette" aria-hidden="true"></div>

  {#if isWindowTooSmall()}
    <div class="inner-layout-small-window">
      <SmallWindowNotice message="Стол недоступен" />
    </div>
  {:else}
    <InnerHeader {onlogout} />
    <div class="inner-layout-content">
      {@render children?.()}
    </div>
  {/if}

  <NewsTicker />
</main>

<style>
  .inner-layout {
    :global(.scene-image) {
      inset: 0;
      animation: none;
      will-change: auto;
    }
  }

  .inner-layout-content {
    position: absolute;
    z-index: 3;
    inset: 64px 0 52px;
    overflow: auto;
    padding: 16px;
  }

  .inner-layout-small-window {
    position: absolute;
    z-index: 3;
    inset: clamp(96px, 18vh, 140px) 0 52px;
    display: grid;
    place-items: center;
    padding: 12px 16px;
  }

  .inner-layout.is-window-too-small {
    min-width: 0;
    min-height: 0;
  }
</style>
