<script lang="ts">
  import type { Snippet } from 'svelte'
  import NewsTicker from '../ui/NewsTicker.svelte'
  import { isWindowTooSmall } from '../viewport/viewport.svelte.ts'
  import { useVisibleArea } from '../viewport/visible-area.svelte.ts'
  import ConnectionStrip from '../ui/ConnectionStrip.svelte'
  import InnerHeader from './InnerHeader.svelte'
  import SmallWindowNotice from './SmallWindowNotice.svelte'

  let {
    onlogout,
    profileName,
    isMaster,
    activeRoute,
    connectionNotice,
    isReplaced = false,
    compact,
    footer,
    children,
  }: {
    onlogout: () => void
    profileName?: string
    isMaster: boolean
    activeRoute: string
    // The connection is lost: the section stays, and this line stands over it
    connectionNotice?: string
    // Another layout is on the screen: only the opened section stays, hidden
    isReplaced?: boolean
    // A section on a smartphone: no header and ticker, the bar of the smartphone view under it
    compact?: { top: Snippet; bottom: Snippet }
    // replaces the news ticker at the bottom, as the scene editor's table bar does
    footer?: Snippet
    children?: Snippet
  } = $props()
  // A section opens in a window of enough size and then stays under the notice: what is typed in it is not lost
  let hasFitted = $state(false)

  const isTooSmall = $derived(isWindowTooSmall() && !compact)

  // A section of the smartphone view does not count: the table under its tabs must not load after it
  $effect.pre(() => {
    if (!isWindowTooSmall()) hasFitted = true
  })
  const visible = useVisibleArea()

  let section = $state<HTMLElement>()

  // An open modal dialog makes the rest of the page inert, also while it is hidden itself
  $effect(() => {
    if (!isReplaced) return
    for (const dialog of section?.querySelectorAll<HTMLDialogElement>('dialog[open]') ?? []) dialog.close()
  })
</script>

<main
  class="app inner-layout"
  class:is-window-too-small={isTooSmall}
  class:is-compact={!!compact}
  class:is-replaced={isReplaced}
  inert={isReplaced}
  style:height={compact && visible.current && `calc(${visible.current.height}px - var(--view-as-height))`}
  style:top={compact && visible.current && `${visible.current.top}px`}
>
  <div class="scene-image" aria-hidden="true"></div>
  <div class="scene-layer vignette" aria-hidden="true"></div>

  {#if isReplaced}
    <!-- Nothing of its own -->
  {:else if compact}
    <div class="inner-layout-compact-top">{@render compact.top()}</div>
  {:else if isTooSmall}
    <div class="inner-layout-small-window">
      <SmallWindowNotice />
    </div>
  {:else}
    <InnerHeader {onlogout} {profileName} {isMaster} {activeRoute} />
  {/if}

  {#if connectionNotice && !isReplaced && !isTooSmall}
    <div class="inner-layout-notice"><ConnectionStrip wrap={!!compact} text={connectionNotice} /></div>
  {/if}

  {#if hasFitted || compact}
    <!-- Takes focus back when the phone closes and what opened it is gone -->
    <div class="inner-layout-content" class:is-covered={isTooSmall} inert={isTooSmall} tabindex="-1">
      <div class="inner-layout-section" bind:this={section}>
        {@render children?.()}
      </div>
    </div>
  {/if}

  {#if isReplaced}
    <!-- Nothing of its own -->
  {:else if compact}
    <div class="inner-layout-compact-bottom">{@render compact.bottom()}</div>
  {:else if footer && !isTooSmall}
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

  /* In the free space between the buttons of the header and the section, so that nothing moves. Above the header:
     its lower edge would take the hover */
  .inner-layout-notice {
    position: absolute;
    z-index: 5;
    inset: 54px 0 auto;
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

  /* The smartphone: a column as high as the visible part of the screen */
  .inner-layout.is-compact {
    position: fixed;
    top: 0;
    left: 0;
    width: 100%;
    display: flex;
    flex-direction: column;
    min-width: 0;
    height: calc(100dvh - var(--view-as-height));
    min-height: 0;
    container: compact-view / size;

    > .inner-layout-notice,
    > .inner-layout-compact-top,
    > .inner-layout-compact-bottom {
      position: relative;
      z-index: 3;
      inset: auto;
      flex: none;
      width: 100%;
      max-width: 560px;
      margin: 0 auto;
    }

    > .inner-layout-content {
      position: relative;
      inset: auto;
      flex: 1;
      min-height: 0;
      width: 100%;
      max-width: 560px;
      margin: 0 auto;
      padding: 8px;
    }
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
