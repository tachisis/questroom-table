<!--
@component
Search box with a magnifier and a clear button; Esc clears it. `onsearch` gets every change, typed or cleared, so the parent filters at once.

**Use for:** filtering a list while typing.

**Not for:** ordinary text input (TextInput).
-->

<script lang="ts">
  import type { HTMLInputAttributes } from 'svelte/elements'
  import Icon from './Icon.svelte'

  type Props = {
    value?: string
    label: string
    size?: 'medium' | 'small'
    onsearch?: (value: string) => void
  } & Omit<HTMLInputAttributes, 'class' | 'value' | 'size' | 'type' | 'aria-label'>

  let { value = $bindable(''), label, size = 'medium', onsearch, disabled, ...rest }: Props = $props()

  function updateSearch(next: string) {
    value = next
    onsearch?.(next)
  }
</script>

<span class="search-field" data-size={size}>
  <Icon name="search" />
  <input
    type="text"
    autocomplete="off"
    spellcheck="false"
    aria-label={label}
    {value}
    {disabled}
    oninput={(event) => updateSearch(event.currentTarget.value)}
    onkeydown={(event) => {
      if (event.key === 'Escape' && value) updateSearch('')
    }}
    {...rest}
  />
  {#if value}
    <button
      class="search-field-clear"
      type="button"
      aria-label="Очистить поиск"
      title="Очистить поиск"
      data-testid="search-field-clear"
      {disabled}
      onclick={() => updateSearch('')}
    >
      <Icon name="close-small" />
    </button>
  {/if}
</span>

<style>
  .search-field {
    position: relative;
    min-width: 0;
    display: flex;
    align-items: center;

    > :global(.icon) {
      position: absolute;
      left: 12px;
      color: var(--text-muted);
      pointer-events: none;
    }

    input {
      width: 100%;
      height: 40px;
      padding: 0 36px;
      border: 0;
      border-radius: var(--radius-s);
      background: var(--surface-input);
      box-shadow: inset 0 0 0 1px var(--line);
      color: var(--text);
      font: 400 13px/1 var(--font-text);
      outline: none;
      transition: box-shadow 0.2s;
    }

    input::placeholder {
      color: var(--text-faint);
    }

    input:focus-visible {
      box-shadow:
        inset 0 0 0 1px var(--cyan),
        0 0 0 3px color-mix(in srgb, var(--cyan) 15%, transparent);
    }

    input:disabled {
      color: var(--text-muted);
    }
  }

  .search-field[data-size='small'] {
    > :global(.icon) {
      left: 10px;
    }

    input {
      height: 32px;
      padding: 0 32px 0 34px;
    }

    .search-field-clear {
      right: 0;
    }
  }

  .search-field-clear {
    position: absolute;
    right: 4px;
    width: 32px;
    height: 32px;
    display: grid;
    place-items: center;
    padding: 0;
    border: 0;
    border-radius: var(--radius-xs);
    background: transparent;
    color: var(--text-muted);
    cursor: pointer;
    transition: color 0.2s;

    :global(.icon) {
      width: 14px;
      height: 14px;
    }
  }

  .search-field-clear:focus-visible {
    outline: 2px solid var(--cyan);
    outline-offset: 2px;
  }

  @media (hover: hover) {
    .search-field {
      input:hover:not(:disabled, :focus-visible) {
        box-shadow: inset 0 0 0 1px var(--cyan);
      }
    }

    .search-field-clear:hover:not(:disabled) {
      color: var(--text-strong);
    }
  }
</style>
