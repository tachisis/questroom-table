<!--
@component
Header of a phone screen: «back» with a counter, then the title with the line of the owner. `children` replaces the title, as in a conversation.

**Use for:** every screen of the phone.

**Not for:** headers of the site (InnerHeader, BlockTitle).
-->

<script lang="ts">
  import { onMount, tick, type Snippet } from 'svelte'
  import CountBadge from '../../ui/CountBadge.svelte'
  import IconButton from '../../ui/IconButton.svelte'

  interface Props {
    title?: string
    subtitle?: string
    back?: { label: string; count?: number; onclick: () => void }
    children?: Snippet
  }

  let { title = '', subtitle = '', back, children }: Props = $props()

  let heading = $state<HTMLElement>()

  // The pressed button is gone with the previous screen, and focus must not fall out of the phone.
  // After tick: the dialog opens in the same flush and would take the focus back
  onMount(() => void tick().then(() => heading?.focus({ preventScroll: true })))
</script>

<header class="phone-header" class:has-back={!!back}>
  {#if back}
    <span class="phone-header-back">
      <IconButton
        icon="left"
        size="large"
        tone="plain"
        label={back.label}
        data-testid="phone-back"
        onclick={back.onclick}
      />
      <CountBadge count={back.count ?? 0} data-testid="phone-back-count" />
    </span>
  {/if}
  {#if children}
    {@render children()}
  {:else}
    <div class="phone-header-text">
      <h2 class="phone-title" tabindex="-1" bind:this={heading}>{title}</h2>
      {#if subtitle}<p class="phone-owner" data-testid="phone-owner">{subtitle}</p>{/if}
    </div>
  {/if}
</header>

<style>
  .phone-header {
    min-height: calc(66px + var(--phone-camera-space, 0px));
    flex: none;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: calc(10px + var(--phone-camera-space, 0px)) 14px 10px;
    border-bottom: 1px solid var(--phone-line);
    background: var(--phone-chrome);
  }

  .phone-header.has-back {
    padding-left: 4px;
  }

  .phone-header-back {
    position: relative;
    flex: none;

    :global(.count-badge) {
      position: absolute;
      top: 0;
      right: -4px;
    }
  }

  .phone-title {
    margin: 0;
    color: var(--text-title);
    font: 500 20px/1.2 var(--font-display);
    letter-spacing: 0.06em;
    outline: none;
    overflow-wrap: anywhere;
  }
</style>
