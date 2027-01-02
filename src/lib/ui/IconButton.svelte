<!--
@component
Button with one icon. `label` is required: it is the only name a screen reader gets. `size`: medium is a 32 px square, large a 44 px circle. `tone`: default has a frame, plain and danger are the icon alone, alert keeps the frame with a red icon for deleting over a picture, primary is filled with red. `lit` is a switch that is on (cyan) or off (muted), such as the eye of what players see. `pulse` is a soft ring that reminds of the button. `aria-disabled` instead of `disabled` keeps the button pressable, so that it can explain why it does not work. `caption` is a short word beside the icon of a medium button, such as the state of what the switch controls; `label` stays the name.

**Use for:** close, edit, back, send and show/hide where an icon is enough, or an icon with a one-word `caption`.

**Not for:** an action that needs words (SecondaryButton, PrimaryButton); showing to players on a touch screen (RevealButton).
-->

<script lang="ts">
  import type { HTMLButtonAttributes } from 'svelte/elements'
  import Icon, { type IconName } from './Icon.svelte'

  type Props = {
    icon: IconName
    label: string
    size?: 'medium' | 'large'
    tone?: 'default' | 'plain' | 'danger' | 'alert' | 'primary'
    lit?: boolean
    pulse?: boolean
    /** A short word beside the icon; the medium button grows to fit it, the large one stays round */
    caption?: string
  } & Omit<HTMLButtonAttributes, 'class' | 'aria-label'>

  let {
    icon,
    label,
    size = 'medium',
    tone = 'default',
    lit,
    pulse = false,
    caption,
    type = 'button',
    ...rest
  }: Props = $props()
</script>

<button
  class="icon-button"
  class:is-pulsing={pulse}
  class:has-caption={caption}
  data-size={size}
  data-tone={tone}
  data-lit={lit}
  {type}
  aria-label={label}
  title={label}
  {...rest}
>
  <Icon name={icon} />
  {#if caption}<span class="icon-button-caption">{caption}</span>{/if}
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

  .icon-button.has-caption {
    width: auto;
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 0 8px;
  }

  .icon-button-caption {
    font: 500 11px/1 var(--font-mono);
    letter-spacing: 0.1em;
    text-transform: uppercase;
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

  .icon-button[data-tone='danger'],
  .icon-button[data-tone='alert'] {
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

  .icon-button::before {
    position: absolute;
    inset: 0;
    border-radius: inherit;
    content: '';
    pointer-events: none;
  }

  .icon-button.is-pulsing {
    color: var(--text-strong);
  }

  .icon-button.is-pulsing::before {
    animation: icon-button-pulse 2.4s ease-out infinite;
  }

  @keyframes icon-button-pulse {
    0% {
      box-shadow: 0 0 0 0 color-mix(in srgb, var(--cyan) 60%, transparent);
    }

    70%,
    100% {
      box-shadow: 0 0 0 12px color-mix(in srgb, var(--cyan) 0%, transparent);
    }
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
