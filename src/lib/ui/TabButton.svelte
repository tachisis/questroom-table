<!--
@component
Tab or toggle chip, 32 px; `count` adds a number. The parent sets `role` and `aria-selected` or `aria-pressed`.

**Use for:** sections of a pane and players on the table.

**Not for:** the bottom bar of a small screen (BottomTabs); an action (SecondaryButton).
-->

<script lang="ts">
  import type { Snippet } from 'svelte'
  import type { HTMLButtonAttributes } from 'svelte/elements'

  type Props = {
    selected?: boolean
    count?: number | string
    children?: Snippet
  } & Omit<HTMLButtonAttributes, 'class'>

  let { selected = false, count, type = 'button', children, ...rest }: Props = $props()
</script>

<button class="tab-button" class:is-selected={selected} {type} {...rest}>
  <span class="tab-button-label">{@render children?.()}</span>{#if count !== undefined}<i>{count}</i>{/if}
</button>

<style>
  .tab-button {
    height: 32px;
    min-width: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    padding: 0 8px;
    border: 0;
    border-radius: var(--radius-m);
    background: var(--surface-tile);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--cyan) 30%, transparent);
    color: var(--text-2);
    cursor: pointer;
    font: 500 11px/1 var(--font-mono);
    letter-spacing: 0.1em;
    text-transform: uppercase;
    white-space: nowrap;
    transition:
      box-shadow 0.25s,
      color 0.25s;

    i {
      color: var(--text-muted);
      font-style: normal;
    }
  }

  /* A name too long for a narrow tab: the parent gives the full one in title */
  .tab-button-label {
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .tab-button:focus-visible {
    outline: 2px solid var(--cyan);
    outline-offset: 2px;
  }

  .tab-button.is-selected {
    background: var(--surface-selected);
    box-shadow:
      inset 0 0 0 1px var(--red),
      0 0 14px color-mix(in srgb, var(--red-glow) 40%, transparent);
    color: var(--text-strong);

    i {
      color: var(--red-text);
    }
  }

  .tab-button:disabled {
    opacity: 0.4;
    cursor: default;
  }

  @media (hover: hover) {
    .tab-button:hover:not(:disabled, .is-selected) {
      box-shadow:
        inset 0 0 0 1px var(--cyan),
        0 0 14px color-mix(in srgb, var(--cyan) 25%, transparent);
      color: var(--text-strong);
    }
  }
</style>
