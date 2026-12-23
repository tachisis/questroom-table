<script lang="ts">
  // Button with one icon: close, edit, back, send. label is required: it is the only name a screen reader gets.
  // size: medium is a 32 px square, large a 44 px circle.
  // aria-disabled instead of disabled keeps the button pressable, so that it can explain why it does not work.
  // lit: a switch that is on (cyan) or off (muted), such as the eye of what players see.
  // tone: default has a frame, plain and danger are the icon alone, primary is filled with red.
  import type { HTMLButtonAttributes } from 'svelte/elements'
  import Icon, { type IconName } from './Icon.svelte'

  type Props = {
    icon: IconName
    label: string
    size?: 'medium' | 'large'
    tone?: 'default' | 'plain' | 'danger' | 'primary'
    lit?: boolean
  } & Omit<HTMLButtonAttributes, 'class' | 'aria-label'>

  let { icon, label, size = 'medium', tone = 'default', lit, type = 'button', ...rest }: Props = $props()
</script>

<button
  class="icon-button"
  data-size={size}
  data-tone={tone}
  data-lit={lit}
  {type}
  aria-label={label}
  title={label}
  {...rest}
>
  <Icon name={icon} />
</button>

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

  .icon-button[data-size='large'] {
    width: 44px;
    height: 44px;
    border-radius: 50%;

    :global(.icon) {
      width: 20px;
      height: 20px;
    }
  }

  .icon-button[data-size='large']::after {
    inset: 0;
  }

  .icon-button[data-tone='plain'],
  .icon-button[data-tone='danger'] {
    background: none;
    box-shadow: none;
  }

  .icon-button[data-tone='danger'] {
    color: var(--red-text);
  }

  .icon-button[data-tone='primary'] {
    background: var(--red-deep);
    box-shadow: none;
    color: var(--text-strong);
  }

  .icon-button[data-lit='true'] {
    color: var(--cyan-text);
  }

  .icon-button[data-lit='false'] {
    color: var(--text-muted);
  }

  .icon-button:focus-visible {
    outline: 2px solid var(--cyan);
    outline-offset: 2px;
  }

  .icon-button:disabled,
  .icon-button[aria-disabled='true'] {
    color: var(--text-faint);
    cursor: default;
  }

  .icon-button[data-tone='primary']:disabled {
    background: var(--surface-disabled);
    box-shadow: inset 0 0 0 1px var(--line);
  }

  @media (hover: hover) {
    .icon-button:hover:not(:disabled, [aria-disabled='true']) {
      color: var(--text-strong);
    }

    .icon-button[data-tone='default']:hover:not(:disabled, [aria-disabled='true']) {
      box-shadow:
        inset 0 0 0 1px var(--cyan),
        0 0 14px color-mix(in srgb, var(--cyan) 25%, transparent);
    }

    .icon-button[data-tone='primary']:hover:not(:disabled, [aria-disabled='true']) {
      box-shadow: 0 0 14px color-mix(in srgb, var(--red-glow) 40%, transparent);
    }
  }
</style>
