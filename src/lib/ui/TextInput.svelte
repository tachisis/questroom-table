<!--
@component
One-line text field, 40 px (small: 32 px). The title variant is for the name of a scene, location or character.

**Use for:** one line of text.

**Not for:** several lines (TextArea); search (SearchField); choosing from a list (SelectField).
-->

<script lang="ts">
  import type { HTMLInputAttributes } from 'svelte/elements'

  type Props = {
    value?: string | null
    variant?: 'default' | 'title'
    size?: 'medium' | 'small'
    error?: boolean
  } & Omit<HTMLInputAttributes, 'class' | 'value' | 'size'>

  let { value = $bindable(''), variant = 'default', size = 'medium', error = false, ...rest }: Props = $props()
</script>

<input
  class="text-input"
  class:is-title={variant === 'title'}
  data-size={size}
  class:is-error={error}
  aria-invalid={error || undefined}
  bind:value
  {...rest}
/>

<style>
  .text-input {
    width: 100%;
    height: 40px;
    padding: 0 12px;
    border: 0;
    border-radius: var(--radius-s);
    background: var(--surface-input);
    box-shadow: inset 0 0 0 1px var(--line);
    color: var(--text);
    font: 400 13px/1 var(--font-text);
    outline: none;
    transition: box-shadow 0.2s;
  }

  .text-input[data-size='small'] {
    height: 32px;
  }

  .text-input::placeholder {
    color: var(--text-faint);
  }

  .text-input:focus-visible {
    box-shadow:
      inset 0 0 0 1px var(--cyan),
      0 0 0 3px color-mix(in srgb, var(--cyan) 15%, transparent);
  }

  .text-input:disabled {
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--line) 60%, transparent);
    color: var(--text-muted);
    cursor: default;
  }

  .text-input.is-title {
    color: var(--text-strong);
    font: 500 20px/1.2 var(--font-display);
    letter-spacing: 0.02em;
  }

  /* The placeholder takes the input's baseline, so a smaller placeholder font sat low;
     an empty title field uses the placeholder font itself */
  .text-input.is-title:placeholder-shown {
    font: 400 14px/1.2 var(--font-text);
    letter-spacing: 0;
  }

  .text-input.is-error {
    box-shadow:
      inset 0 0 0 1px var(--red),
      0 0 0 3px color-mix(in srgb, var(--red) 15%, transparent);
  }

  @media (hover: hover) {
    .text-input:hover:not(:disabled, :focus-visible, .is-error) {
      box-shadow: inset 0 0 0 1px var(--cyan);
    }
  }

  /* Safari zooms the page in on a field with smaller text */
  @media (pointer: coarse) {
    .text-input:not(.is-title) {
      font-size: 16px;
    }
  }
</style>
