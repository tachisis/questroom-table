<!--
@component
Tab or toggle chip, 32 px; `count` adds a number. The parent sets `role` and `aria-selected` or `aria-pressed`.
`variant="section"` is a large name with a red line under the chosen one; its `count` is a red badge.

**Use for:** sections of a pane and players on the table; `section` for the sections of a page.

**Not for:** the bottom bar of a small screen (BottomTabs); an action (SecondaryButton).
-->

<script lang="ts">
  import type { Snippet } from 'svelte'
  import type { HTMLButtonAttributes } from 'svelte/elements'
  import CountBadge from './CountBadge.svelte'

  type Props = {
    selected?: boolean
    count?: number | string
    variant?: 'chip' | 'section'
    children?: Snippet
  } & Omit<HTMLButtonAttributes, 'class'>

  let { selected = false, count, variant = 'chip', type = 'button', children, ...rest }: Props = $props()
</script>

<button class="tab-button" class:is-section={variant === 'section'} class:is-selected={selected} {type} {...rest}>
  <span class="tab-button-label">
    {@render children?.()}
  </span>{#if count !== undefined}{#if variant === 'section'}<CountBadge count={Number(count)} />{:else}<i>
        {count}
      </i>{/if}{/if}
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

  /* A section of a page: no frame, a line under the chosen one */
  .tab-button.is-section {
    position: relative;
    height: 40px;
    gap: 8px;
    padding: 0;
    border-radius: 0;
    background: none;
    box-shadow: none;
    color: var(--text-muted);
    font: 500 17px/1.2 var(--font-display);
    text-shadow: 0 0 8px var(--bg);
    transition: color 0.25s;

    &::after {
      position: absolute;
      right: 0;
      bottom: 0;
      left: 0;
      height: 2px;
      content: '';
    }

    &.is-selected {
      color: var(--text-strong);

      &::after {
        background: var(--red);
        box-shadow: 0 0 14px var(--red-glow);
      }
    }
  }

  @media (hover: hover) {
    .tab-button:hover:not(:disabled, .is-selected) {
      box-shadow:
        inset 0 0 0 1px var(--cyan),
        0 0 14px color-mix(in srgb, var(--cyan) 25%, transparent);
      color: var(--text-strong);
    }

    .tab-button.is-section:hover:not(:disabled, .is-selected) {
      box-shadow: none;
      color: var(--text-strong);
    }
  }
</style>
