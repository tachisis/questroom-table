<script lang="ts">
  import type { Snippet } from 'svelte'
  import NewsTicker from '../ui/NewsTicker.svelte'
  import { isWindowTooSmall } from '../viewport/viewport.svelte.ts'
  import InnerHeader from './InnerHeader.svelte'
  import SmallWindowNotice from './SmallWindowNotice.svelte'
  import DialogPanel from '../ui/DialogPanel.svelte'
  import Icon from '../ui/Icon.svelte'
  import PrimaryButton from '../ui/PrimaryButton.svelte'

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
  let retrying = $state(false)
  // A section opens in a window of enough size and then stays under the notice: what is typed in it is not lost
  let hasFitted = $state(false)

  $effect.pre(() => {
    if (!isWindowTooSmall()) hasFitted = true
  })

  async function retryConnection() {
    retrying = true
    try {
      await onretry()
    } finally {
      retrying = false
    }
  }
</script>

<main class="app inner-layout" class:is-window-too-small={isWindowTooSmall()}>
  <div class="scene-image" aria-hidden="true"></div>
  <div class="scene-layer vignette" aria-hidden="true"></div>

  {#if isWindowTooSmall()}
    <div class="inner-layout-small-window">
      <SmallWindowNotice message="Стол недоступен" />
    </div>
  {:else}
    <InnerHeader {onlogout} {profileName} {isMaster} {activeRoute} />
  {/if}

  {#if hasFitted}
    <!-- Takes focus back when the phone closes and what opened it is gone -->
    <div class="inner-layout-content" class:is-covered={isWindowTooSmall()} inert={isWindowTooSmall()} tabindex="-1">
      <div class="inner-layout-section" inert={connectionLost}>
        {@render children?.()}
      </div>
      {#if connectionLost}
        <div class="connection-overlay" role="alert" data-testid="connection-overlay">
          <DialogPanel err>
            <h2 class="dialog-title">Нет связи с сервером</h2>
            <p class="dialog-text">Проверь интернет и попробуй ещё раз.</p>
            <PrimaryButton size="medium" loading={retrying} disabled={retrying} onclick={retryConnection}>
              <span>Повторить</span><Icon name="retry" />
            </PrimaryButton>
          </DialogPanel>
        </div>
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

  /* Both: a part of the map makes itself visible, and dialogs of the section are above the page */
  .inner-layout-content.is-covered {
    visibility: hidden;
    content-visibility: hidden;
  }

  .inner-layout-section {
    height: 100%;
  }

  .connection-overlay {
    position: absolute;
    z-index: 5;
    inset: 0;
    display: grid;
    place-items: center;
    padding: 16px;
    background: color-mix(in srgb, var(--bg) 72%, transparent);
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
