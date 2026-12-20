<script lang="ts">
  import type { Snippet } from 'svelte'
  import NewsTicker from '../ui/NewsTicker.svelte'
  import { isWindowTooSmall } from '../viewport/viewport.svelte.ts'
  import InnerHeader, { type TableLink } from './InnerHeader.svelte'
  import SmallWindowNotice from './SmallWindowNotice.svelte'
  import DialogPanel from '../ui/DialogPanel.svelte'
  import PrimaryButton from '../ui/PrimaryButton.svelte'

  let {
    onlogout,
    onretry,
    profileName,
    isMaster,
    activeRoute,
    connectionLost,
    tableLink,
    footer,
    children,
  }: {
    onlogout: () => void
    onretry: () => Promise<void>
    profileName?: string
    isMaster: boolean
    activeRoute: string
    connectionLost: boolean
    tableLink?: TableLink
    // replaces the news ticker at the bottom, as the scene editor's table bar does
    footer?: Snippet
    children?: Snippet
  } = $props()
  let retrying = $state(false)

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
    <InnerHeader {onlogout} {profileName} {isMaster} {activeRoute} {tableLink} />
    <div class="inner-layout-content">
      <div class="inner-layout-section" inert={connectionLost}>
        {@render children?.()}
      </div>
      {#if connectionLost}
        <div class="connection-overlay" role="alert">
          <DialogPanel err>
            <h2 class="dialog-title">Нет связи с сервером</h2>
            <p class="dialog-text">Проверь интернет и попробуй ещё раз.</p>
            <PrimaryButton size="medium" loading={retrying} disabled={retrying} onclick={retryConnection}>
              <span>Повторить</span><svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"></path>
              </svg>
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
