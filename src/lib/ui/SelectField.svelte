<!--
@component
Dropdown with a chevron; the options come as children. medium is 40 px, small 32 px. `icon` adds a leading icon, `highlighted` paints the field red (a chosen item).

**Use for:** one value out of a list.

**Not for:** choosing players (PlayerPicker); two or three views (TabButton).
-->

<script lang="ts">
  import type { Snippet } from 'svelte'
  import type { HTMLSelectAttributes } from 'svelte/elements'
  import Icon, { type IconName } from './Icon.svelte'

  type Props = {
    value?: unknown
    size?: 'medium' | 'small'
    icon?: IconName
    highlighted?: boolean
    children?: Snippet
  } & Omit<HTMLSelectAttributes, 'class' | 'value' | 'size'>

  let { value = $bindable(), size = 'medium', icon, highlighted = false, children, ...rest }: Props = $props()
</script>

<span class="select-field" data-size={size} class:has-icon={!!icon} class:is-highlighted={highlighted}>
  <select bind:value {...rest}>{@render children?.()}</select>
  {#if icon}<span class="select-field-icon"><Icon name={icon} /></span>{/if}
  <span class="select-field-chevron"><Icon name="chevron" /></span>
</span>

<style>
  .select-field {
    position: relative;
    min-width: 0;
    display: flex;
    align-items: center;

    select {
      width: 100%;
      height: 40px;
      padding: 0 32px 0 12px;
      border: 0;
      border-radius: var(--radius-s);
      background: var(--surface-input);
      box-shadow: inset 0 0 0 1px var(--line);
      color: var(--text);
      cursor: pointer;
      font: 400 13px/1 var(--font-text);
      outline: none;
      appearance: none;
      transition:
        box-shadow 0.2s,
        color 0.2s;
    }

    select:focus-visible {
      box-shadow:
        inset 0 0 0 1px var(--cyan),
        0 0 0 3px color-mix(in srgb, var(--cyan) 15%, transparent);
    }

    select:disabled {
      box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--line) 60%, transparent);
      color: var(--text-muted);
      cursor: default;
    }

    :global(option) {
      background: var(--surface-disabled);
      color: var(--text);
    }
  }

  .select-field-icon,
  .select-field-chevron {
    position: absolute;
    display: flex;
    color: var(--text-muted);
    pointer-events: none;
    transition: color 0.2s;
  }

  .select-field-chevron {
    right: 10px;

    :global(.icon) {
      width: 14px;
      height: 14px;
    }
  }

  .select-field-icon {
    left: 10px;
  }

  .select-field[data-size='small'] {
    select {
      height: 32px;
      color: var(--text-2);
    }
  }

  .select-field.has-icon {
    select {
      padding-left: 34px;
    }
  }

  .select-field.is-highlighted {
    select {
      background: var(--surface-selected);
      box-shadow:
        inset 0 0 0 1px var(--red),
        0 0 14px color-mix(in srgb, var(--red-glow) 40%, transparent);
      color: var(--text-strong);
    }

    .select-field-icon {
      color: var(--text-strong);
    }
  }

  @media (hover: hover) {
    .select-field:not(.is-highlighted) {
      select:hover:not(:disabled, :focus-visible) {
        box-shadow: inset 0 0 0 1px var(--cyan);
      }
    }
  }

  /* Safari zooms the page in on a field with smaller text */
  @media (pointer: coarse) {
    .select-field {
      select {
        font-size: 16px;
      }
    }
  }
</style>
