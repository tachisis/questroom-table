<script lang="ts">
  // Whether players see a location or an article, with the button that changes it at once
  import Icon from '../../ui/Icon.svelte'
  import SecondaryButton from '../../ui/SecondaryButton.svelte'

  interface Props {
    isOpen: boolean
    text?: string
    busy: boolean
    ontoggle: () => void
  }

  let { isOpen, text, busy, ontoggle }: Props = $props()
</script>

<div class="materials-access" class:is-closed={!isOpen} data-testid="materials-access" data-open={isOpen}>
  <Icon name={isOpen ? 'eye' : 'eye-off'} />
  <div>
    <b>{isOpen ? 'Открыта игрокам' : 'Скрыта от игроков'}</b>
    {#if text}<span>{text}</span>{/if}
  </div>
  <SecondaryButton data-testid="materials-access-toggle" disabled={busy} onclick={ontoggle}>
    {isOpen ? 'Скрыть от игроков' : 'Открыть игрокам'}
  </SecondaryButton>
</div>

<style>
  .materials-access {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 10px 12px;
    background: var(--surface-tile);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--cyan) 30%, transparent);
    color: var(--cyan-text);

    > :global(.icon) {
      width: 20px;
      height: 20px;
    }

    > div {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 2px;
      color: var(--text-2);
      font: 400 13px/1.4 var(--font-text);
    }

    b {
      color: var(--text);
      font-weight: 500;
    }
  }

  .materials-access.is-closed {
    background: var(--surface-disabled);
    box-shadow: inset 0 0 0 1px var(--line);
    color: var(--text-muted);
  }
</style>
