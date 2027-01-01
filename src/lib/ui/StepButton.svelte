<!--
@component
Button that moves a number by one step. `small` is a 20 px icon beside a scale; `wide` spells out «−1» or «+1» where one press changes several characters at once. `label` is required: it says what changes.

**Use for:** «+» and «−» of a stat.

**Not for:** other actions with an icon (IconButton).
-->

<script lang="ts">
  import type { HTMLButtonAttributes } from 'svelte/elements'
  import Icon from './Icon.svelte'

  type Props = {
    delta: 1 | -1
    label: string
    size?: 'small' | 'wide'
  } & Omit<HTMLButtonAttributes, 'class' | 'aria-label'>

  let { delta, label, size = 'small', ...rest }: Props = $props()
</script>

<button type="button" class="step-button" data-size={size} data-delta={delta} aria-label={label} {...rest}>
  {#if size === 'wide'}
    {delta > 0 ? '+1' : '−1'}
  {:else}
    <Icon name={delta > 0 ? 'plus' : 'minus'} />
  {/if}
</button>

<style>
  .step-button {
    position: relative;
    width: 20px;
    height: 20px;
    flex: none;
    display: grid;
    place-items: center;
    padding: 0;
    border: 0;
    border-radius: var(--radius-xs);
    background: var(--surface-input);
    box-shadow: inset 0 0 0 1px var(--line);
    color: var(--text-2);
    cursor: pointer;
    font: 500 13px/1 var(--font-mono);
    transition:
      box-shadow 0.2s,
      color 0.2s;

    :global(.icon) {
      width: 12px;
      height: 12px;
      stroke-width: 2.4;
    }
  }

  .step-button::after {
    position: absolute;
    inset: -8px -2px;
    content: '';
  }

  .step-button[data-size='wide'] {
    width: 56px;
    height: 32px;
  }

  .step-button[data-size='wide']::after {
    inset: -6px 0;
  }

  .step-button:focus-visible {
    outline: 2px solid var(--cyan);
    outline-offset: 2px;
  }

  .step-button:disabled {
    color: var(--text-muted);
    cursor: default;
    opacity: 0.4;
  }

  @media (hover: hover) {
    .step-button:hover:not(:disabled) {
      box-shadow:
        inset 0 0 0 1px var(--cyan),
        0 0 10px color-mix(in srgb, var(--cyan) 25%, transparent);
      color: var(--text-strong);
    }
  }
</style>
