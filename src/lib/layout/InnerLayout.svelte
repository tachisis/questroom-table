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
    isReplaced = false,
    footer,
    children,
  }: {
    onlogout: () => void
    onretry: () => Promise<void>
    profileName?: string
    isMaster: boolean
    activeRoute: string
    connectionLost: boolean
    // Another layout is on the screen: only the opened section stays, hidden
    isReplaced?: boolean
    // replaces the news ticker at the bottom, as the scene editor's table bar does
    footer?: Snippet
    children?: Snippet
  } = $props()
  // A section opens in a window of enough size and then stays under the notice: what is typed in it is not lost
  let hasFitted = $state(false)

  $effect.pre(() => {
    if (!isWindowTooSmall()) hasFitted = true
  })

  let section = $state<HTMLElement>()

  // An open modal dialog makes the rest of the page inert, also while it is hidden itself
  $effect(() => {
    if (!isReplaced) return
    for (const dialog of section?.querySelectorAll<HTMLDialogElement>('dialog[open]') ?? []) dialog.close()
  })
</script>

<main
  class="app inner-layout"
  class:is-window-too-small={isWindowTooSmall()}
  class:is-replaced={isReplaced}
  inert={isReplaced}
>
  <div class="scene-image" aria-hidden="true"></div>
  <div class="scene-layer vignette" aria-hidden="true"></div>

  {#if isReplaced}
    <!-- Nothing of its own -->
  {:else if isWindowTooSmall()}
    <div class="inner-layout-small-window">
      <SmallWindowNotice />
    </div>
  {:else}
    <InnerHeader {onlogout} {profileName} {isMaster} {activeRoute} />
  {/if}

  {#if hasFitted}
    <!-- Takes focus back when the phone closes and what opened it is gone -->
    <div class="inner-layout-content" class:is-covered={isWindowTooSmall()} inert={isWindowTooSmall()} tabindex="-1">
      <div class="inner-layout-section" bind:this={section} inert={connectionLost}>
        {@render children?.()}
      </div>
      {#if connectionLost && !isReplaced}
        <ConnectionLostOverlay {onretry} />
      {/if}
    </div>
  {/if}

  {#if isReplaced}
    <!-- Nothing of its own -->
  {:else if footer && !isWindowTooSmall()}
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

  /* Both: a part of the map makes itself visible, and dialogs of the section are above the page */
  .inner-layout-content.is-covered {
    visibility: hidden;
    content-visibility: hidden;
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

  .inner-layout.is-replaced {
    position: fixed;
    inset: 0;
    height: auto;
    visibility: hidden;
  }
</style>
