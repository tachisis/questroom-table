<script lang="ts">
  // The body of a list: placeholders while it loads, an error with «Повторить», an empty state or the content
  import type { Snippet } from 'svelte'
  import CornerFrame from '../../ui/CornerFrame.svelte'
  import Icon from '../../ui/Icon.svelte'
  import SecondaryButton from '../../ui/SecondaryButton.svelte'
  import StatusMessage from '../../ui/StatusMessage.svelte'

  interface Props {
    loadingText: string
    errorTitle: string
    emptyTitle: string
    emptyText?: string
    loaded: boolean
    failed: boolean
    empty: boolean
    // Empty cards while the list loads
    placeholders?: boolean
    onretry: () => void
    // Button under the empty state
    action?: Snippet
    children: Snippet
  }

  let {
    loadingText,
    errorTitle,
    emptyTitle,
    emptyText,
    loaded,
    failed,
    empty,
    placeholders = true,
    onretry,
    action,
    children,
  }: Props = $props()
</script>

{#if !loaded && failed}
  <div class="materials-state">
    <div class="materials-state-box" role="alert" data-testid="materials-error">
      <CornerFrame size={14} thickness={2} />
      <h2>{errorTitle}</h2>
      <p>Похоже, пропала связь с сервером. Проверь интернет и попробуй ещё раз.</p>
      <SecondaryButton data-testid="materials-retry" onclick={onretry}><Icon name="retry" />Повторить</SecondaryButton>
    </div>
  </div>
{:else if !loaded}
  <div class="materials-state-loading" data-testid="materials-loading">
    <StatusMessage tone="info" icon="spinner" role="status">{loadingText}</StatusMessage>
    {#if placeholders}
      <div class="materials-grid" aria-hidden="true">
        {#each { length: 8 }, index (index)}<span class="materials-state-ghost"></span>{/each}
      </div>
    {/if}
  </div>
{:else}
  {#if failed}
    <StatusMessage tone="error" icon="alert" role="status" data-testid="materials-connection">
      Нет связи с сервером, показываем последнее загруженное. Пробую ещё раз…
    </StatusMessage>
  {/if}
  {#if empty}
    <div class="materials-state">
      <div class="materials-state-box" data-testid="materials-empty">
        <CornerFrame tone="cyan" size={14} thickness={2} />
        <h2>{emptyTitle}</h2>
        {#if emptyText}<p>{emptyText}</p>{/if}
        {@render action?.()}
      </div>
    </div>
  {:else}
    {@render children()}
  {/if}
{/if}

<style>
  .materials-state {
    flex: 1;
    min-height: 0;
    display: grid;
    place-items: center;
  }

  .materials-state-box {
    position: relative;
    width: 440px;
    max-width: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
    padding: 32px;
    text-align: center;

    h2 {
      margin: 0;
      color: var(--text-title);
      font: 500 22px/1.2 var(--font-display);
      letter-spacing: 0.08em;
      text-transform: uppercase;
      text-wrap: balance;
    }

    p {
      margin: 0;
      color: var(--text-2);
      font: 400 14px/1.45 var(--font-text);
      text-wrap: pretty;
    }
  }

  .materials-state-loading {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: 16px;
    overflow: hidden;
  }

  /* Shared with the loaded lists, which are passed as children */
  :global(.materials-grid) {
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));

    /* Without it many cards share the height of the list and are squeezed: their content is positioned */
    grid-auto-rows: max-content;
    align-content: start;
    gap: 16px;
    margin: -4px;
    padding: 4px;
    overflow: hidden auto;
    scrollbar-color: var(--line) transparent;
    scrollbar-width: thin;
  }

  .materials-state-ghost {
    aspect-ratio: 3 / 2;
    background: color-mix(in srgb, var(--surface-disabled) 60%, transparent);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--cyan) 15%, transparent);
  }
</style>
