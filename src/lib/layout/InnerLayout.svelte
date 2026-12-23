<script lang="ts">
  import type { Snippet } from 'svelte'
  import NewsTicker from '../ui/NewsTicker.svelte'
  import { isWindowTooSmall } from '../viewport/viewport.svelte.ts'
  import ConnectionLostOverlay from './ConnectionLostOverlay.svelte'
  import InnerHeader from './InnerHeader.svelte'
  import SmallWindowNotice from './SmallWindowNotice.svelte'

  let {
    onlogout,
    onretry,
    profileName,
    isMaster,
    activeRoute,
    connectionLost,
    footer,
    children,
  }: {
    onlogout: () => void
    onretry: () => Promise<void>
    profileName?: string
    isMaster: boolean
    activeRoute: string
    connectionLost: boolean
    // replaces the news ticker at the bottom, as the scene editor's table bar does
    footer?: Snippet
    children?: Snippet
  } = $props()
</script>

<main class="app inner-layout" class:is-window-too-small={isWindowTooSmall()}>
  <div class="scene-image" aria-hidden="true"></div>
  <div class="scene-layer vignette" aria-hidden="true"></div>

  {#if isWindowTooSmall()}
    <div class="inner-layout-small-window">
      <SmallWindowNotice />
    </div>
  {:else}
    <InnerHeader {onlogout} {profileName} {isMaster} {activeRoute} />
    <!-- Takes focus back when the phone closes and what opened it is gone -->
    <div class="inner-layout-content" tabindex="-1">
      <div class="inner-layout-section" inert={connectionLost}>
        {@render children?.()}
      </div>
      {#if connectionLost}
        <ConnectionLostOverlay {onretry} />
      {/if}
    </div>
  {/if}

  {#if footer && !isWindowTooSmall()}
    {@render footer()}
  {:else}
    <NewsTicker />
  {/if}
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
    outline: none;
  }

  .inner-layout-section {
    height: 100%;
  }

  .inner-layout-small-window {
    position: absolute;
    z-index: 3;
    inset: clamp(96px, 18vh, 140px) 0 52px;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    place-items: center;
    padding: 12px 16px;
  }

  .inner-layout.is-window-too-small {
    min-width: 0;
    min-height: 0;
  }
</style>
