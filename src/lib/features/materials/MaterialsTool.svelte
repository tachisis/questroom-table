<script lang="ts">
  // A button in the header of what is open: shows a state and changes it. What the state means and what the press does
  // is in the tooltip, which appears on hover and on keyboard focus.
  import type { IconName } from '../../ui/Icon.svelte'
  import IconButton from '../../ui/IconButton.svelte'

  interface Props {
    icon: IconName
    label: string
    lit: boolean
    // The state now, what follows from it, what the press does
    title: string
    text?: string
    hint?: string
    busy: boolean
    // It opens a choice of players: whether that is open. The tooltip would cover it.
    expanded?: boolean
    testId: string
    onpress: () => void
  }

  let { icon, label, lit, title, text, hint, busy, expanded, testId, onpress }: Props = $props()
  const uid = $props.id()
</script>

<div class="materials-tool" class:is-expanded={expanded} data-testid={testId} data-lit={lit}>
  <!-- aria-disabled keeps the focus, and with it the tooltip, during the save -->
  <IconButton
    {icon}
    {lit}
    {label}
    title={undefined}
    aria-describedby="{uid}-tooltip"
    aria-disabled={busy}
    aria-expanded={expanded}
    data-testid="{testId}-toggle"
    onclick={onpress}
  />
  <div class="materials-tool-tooltip" id="{uid}-tooltip" role="tooltip" data-testid="{testId}-tooltip">
    <b>{title}</b>
    {#if text}<span>{text}</span>{/if}
    {#if hint}<em>{hint}</em>{/if}
  </div>
</div>

<style>
  .materials-tool {
    position: relative;
    display: flex;
  }

  .materials-tool-tooltip {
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
  .materials-tool:not(.is-expanded):has(:global(:focus-visible)) {
    .materials-tool-tooltip {
      visibility: visible;
    }
  }

  @media (hover: hover) {
    .materials-tool:not(.is-expanded):hover {
      .materials-tool-tooltip {
        visibility: visible;
      }
    }
  }
</style>
