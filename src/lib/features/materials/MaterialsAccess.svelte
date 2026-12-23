<script lang="ts">
  // The eye in the header of an open location or article: shows whether players see it and changes that at once.
  // The tooltip appears on hover and on keyboard focus.
  import IconButton from '../../ui/IconButton.svelte'

  interface Props {
    isOpen: boolean
    // What exactly players see or will see
    text?: string
    busy: boolean
    ontoggle: () => void
  }

  let { isOpen, text, busy, ontoggle }: Props = $props()
  const uid = $props.id()
</script>

<div class="materials-access" data-testid="materials-access" data-open={isOpen}>
  <!-- aria-disabled keeps the focus, and with it the tooltip, during the save -->
  <IconButton
    icon={isOpen ? 'eye' : 'eye-off'}
    lit={isOpen}
    label={isOpen ? 'Скрыть от игроков' : 'Открыть игрокам'}
    title={undefined}
    aria-describedby="{uid}-tooltip"
    aria-disabled={busy}
    data-testid="materials-access-toggle"
    onclick={ontoggle}
  />
  <div class="materials-access-tooltip" id="{uid}-tooltip" role="tooltip" data-testid="materials-access-tooltip">
    <b>{isOpen ? 'Открыта игрокам' : 'Скрыта от игроков'}</b>
    {#if text}<span>{text}</span>{/if}
    <em>{isOpen ? 'Нажми, чтобы скрыть' : 'Нажми, чтобы открыть'}</em>
  </div>
</div>

<style>
  .materials-access {
    position: relative;
    display: flex;
  }

  .materials-access-tooltip {
    position: absolute;
    z-index: 2;
    top: calc(100% + 10px);
    right: 0;
    width: max-content;
    max-width: 280px;
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 12px 14px;
    background: var(--surface-tile), var(--bg);
    box-shadow:
      inset 0 0 0 1px color-mix(in srgb, var(--cyan) 30%, transparent),
      0 12px 32px var(--shadow-depth);
    color: var(--text-2);
    font: 400 13px/1.45 var(--font-text);
    pointer-events: none;
    visibility: hidden;

    b {
      color: var(--text-strong);
      font-weight: 500;
    }

    em {
      color: var(--cyan-text);
      font-style: normal;
    }
  }

  /* Not :focus-within: after a mouse press the tooltip would stay when the pointer leaves */
  .materials-access:has(:global(:focus-visible)) {
    .materials-access-tooltip {
      visibility: visible;
    }
  }

  @media (hover: hover) {
    .materials-access:hover {
      .materials-access-tooltip {
        visibility: visible;
      }
    }
  }
</style>
