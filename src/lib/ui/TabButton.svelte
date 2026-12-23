<script lang="ts">
  // Tab or toggle chip, 32 px: editor sections, master panel tabs, players on the table.
  // checkable: one of several that can be on together, with a box that gets a check mark.
  // The parent sets role and aria-selected or aria-pressed; count adds a number after the label.
  import type { Snippet } from 'svelte'
  import type { HTMLButtonAttributes } from 'svelte/elements'
  import Icon from './Icon.svelte'

  type Props = {
    selected?: boolean
    checkable?: boolean
    count?: number | string
    children?: Snippet
  } & Omit<HTMLButtonAttributes, 'class'>

  let { selected = false, checkable = false, count, type = 'button', children, ...rest }: Props = $props()
</script>

<button class="tab-button" class:is-selected={selected} class:is-checkable={checkable} {type} {...rest}>
  {#if checkable}
    <span class="tab-button-check" aria-hidden="true">
      {#if selected}<Icon name="check" />{/if}
    </span>
  {/if}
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

  .tab-button.is-checkable {
    justify-content: flex-start;
  }

  .tab-button-check {
    width: 14px;
    height: 14px;
    flex: none;
    display: grid;
    place-items: center;
    box-shadow: inset 0 0 0 1px var(--text-muted);

    :global(.icon) {
      width: 12px;
      height: 12px;
      stroke-width: 3;
    }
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

    .tab-button-check {
      background: var(--red);
      box-shadow: none;
      color: var(--bg);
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
