<!--
@component
Checkbox row: custom 18 px box, label and an optional counter on the right. With `onchange` the box is controlled: it shows `checked` and reports the requested value, so a parent may refuse the change. Without it, `bind:checked`. `name` turns it into a radio button of the group with this name.

**Use for:** filters and yes/no choices in a form.

**Not for:** choosing players (PlayerPicker); a long list with one value (SelectField).
-->

<script lang="ts">
  import type { Snippet } from 'svelte'
  import type { HTMLLabelAttributes } from 'svelte/elements'
  import Icon from './Icon.svelte'

  type Props = {
    checked?: boolean
    /** Some of the things it stands for are on, some are off: a dash instead of the check mark */
    indeterminate?: boolean
    disabled?: boolean
    name?: string
    /** small: 32 px rows instead of 40 */
    size?: 'medium' | 'small'
    count?: number | string
    onchange?: (checked: boolean) => void
    children?: Snippet
  } & Omit<HTMLLabelAttributes, 'onchange'>

  let {
    checked = $bindable(false),
    indeterminate = false,
    disabled = false,
    name,
    size = 'medium',
    count,
    onchange,
    children,
    ...rest
  }: Props = $props()
</script>

<label
  class="checkbox-field"
  class:is-checked={checked || indeterminate}
  class:is-disabled={disabled}
  class:is-radio={name !== undefined}
  class:is-small={size === 'small'}
  {...rest}
>
  <input
    type={name === undefined ? 'checkbox' : 'radio'}
    {name}
    {checked}
    {indeterminate}
    {disabled}
    onchange={(event) => {
      const next = event.currentTarget.checked
      if (onchange) {
        event.currentTarget.checked = checked
        onchange(next)
      } else checked = next
    }}
  />
  <span class="checkbox-field-box" aria-hidden="true">
    <Icon name={indeterminate ? 'minus' : 'check'} />
  </span>
  <span class="checkbox-field-label">{@render children?.()}</span>
  {#if count !== undefined}<span class="checkbox-field-count">{count}</span>{/if}
</label>

<style>
  .checkbox-field {
    position: relative;
    min-height: 40px;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 0 8px;
    border-radius: var(--radius-s);
    color: var(--text-2);
    cursor: pointer;
    font: 400 13px/1.2 var(--font-text);
    transition:
      background 0.2s,
      color 0.2s;

    input {
      position: absolute;
      width: 1px;
      height: 1px;
      margin: 0;
      opacity: 0;
    }
  }

  .checkbox-field.is-small {
    min-height: 32px;
  }

  .checkbox-field-box {
    flex: none;
    width: 18px;
    height: 18px;
    display: grid;
    place-items: center;
    border-radius: var(--radius-xs);
    background: var(--surface-input);
    box-shadow: inset 0 0 0 1px var(--line);
    color: transparent;
    transition:
      background 0.2s,
      box-shadow 0.2s,
      color 0.2s;

    :global(.icon) {
      width: 14px;
      height: 14px;
      stroke-width: 2.4;
    }
  }

  .checkbox-field.is-radio {
    .checkbox-field-box {
      border-radius: 50%;
    }
  }

  .checkbox-field-label {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .checkbox-field-count {
    color: var(--text-muted);
    font: 500 13px/1 var(--font-mono);
  }

  .checkbox-field.is-checked {
    color: var(--text-strong);

    .checkbox-field-box {
      background: var(--surface-selected);
      box-shadow:
        inset 0 0 0 1px var(--red),
        0 0 10px color-mix(in srgb, var(--red-glow) 40%, transparent);
      color: var(--text-strong);
    }

    .checkbox-field-count {
      color: var(--red-text);
    }
  }

  .checkbox-field:has(input:focus-visible) {
    outline: 2px solid var(--cyan);
    outline-offset: 2px;
  }

  .checkbox-field.is-disabled {
    cursor: default;
    opacity: 0.55;
  }

  @media (hover: hover) {
    .checkbox-field:hover:not(.is-disabled) {
      background: var(--surface-tile);
      color: var(--text-strong);

      .checkbox-field-box {
        box-shadow: inset 0 0 0 1px var(--cyan);
      }
    }

    .checkbox-field.is-checked:hover:not(.is-disabled) {
      .checkbox-field-box {
        box-shadow:
          inset 0 0 0 1px var(--red),
          0 0 10px color-mix(in srgb, var(--red-glow) 40%, transparent);
      }
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .checkbox-field,
    .checkbox-field-box {
      transition: none;
    }
  }
</style>
