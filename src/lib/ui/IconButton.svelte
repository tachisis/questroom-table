<script lang="ts">
  // Square 32 px button with one icon: close, edit. label is required: it is the only name a screen reader gets.
  import type { HTMLButtonAttributes } from 'svelte/elements'
  import Icon, { type IconName } from './Icon.svelte'

  type Props = {
    icon: IconName
    label: string
  } & Omit<HTMLButtonAttributes, 'class' | 'aria-label'>

  let { icon, label, type = 'button', ...rest }: Props = $props()
</script>

<button class="icon-button" {type} aria-label={label} title={label} {...rest}><Icon name={icon} /></button>

<style>
  .icon-button {
    position: relative;
    width: 32px;
    height: 32px;
    flex: none;
    display: grid;
    place-items: center;
    padding: 0;
    border: 0;
    border-radius: var(--radius-s);
    background: color-mix(in srgb, var(--bg) 80%, transparent);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--text-2) 25%, transparent);
    color: var(--text-2);
    cursor: pointer;
    transition:
      box-shadow 0.2s,
      color 0.2s;
  }

  /* the hit area reaches 44 px */
  .icon-button::after {
    position: absolute;
    inset: -6px;
    content: '';
  }

  .icon-button:focus-visible {
    outline: 2px solid var(--cyan);
    outline-offset: 2px;
  }

  .icon-button:disabled {
    color: var(--text-faint);
    cursor: default;
  }

  @media (hover: hover) {
    .icon-button:hover:not(:disabled) {
      box-shadow:
        inset 0 0 0 1px var(--cyan),
        0 0 14px color-mix(in srgb, var(--cyan) 25%, transparent);
      color: var(--text-strong);
    }
  }
</style>
