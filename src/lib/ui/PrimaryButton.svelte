<!--
@component
The main action, one per area of the screen. The caller passes the label and icon; while loading the button shows «Подключение». `size`: large (full panel width, login), medium, small. `wide` takes the width of its column.

**Use for:** the one main action: «Войти», «Бросить d20», «Запустить сцену».

**Not for:** secondary actions (SecondaryButton); saving a form (SaveButton); an icon alone (IconButton).
-->

<script lang="ts">
  import type { HTMLButtonAttributes } from 'svelte/elements'

  interface Props extends HTMLButtonAttributes {
    size?: 'large' | 'medium' | 'small'
    loading?: boolean
    ok?: boolean
    wide?: boolean
  }

  let {
    size = 'medium',
    loading = false,
    ok = false,
    wide = false,
    type = 'button',
    children,
    ...rest
  }: Props = $props()
</script>

<button
  class="primary-button"
  data-size={size}
  class:is-loading={loading}
  class:is-success={ok}
  class:is-wide={wide}
  {type}
  {...rest}
>
  <span class="iridescent-border is-red" aria-hidden="true"></span>
  {#if loading}
    <span class="spinner" aria-hidden="true"></span><span class="loading-dots">
      Подключение<i>.</i><i>.</i><i>.</i>
    </span>
  {:else}
    {@render children?.()}
  {/if}
</button>

<style>
  .primary-button {
    position: relative;
    height: 44px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 12px;
    padding: 0 22px;
    border: 0;
    border-radius: var(--radius-m);
    background: var(--button);
    color: var(--text-strong);
    cursor: pointer;
    font: 600 13px/1 var(--font-mono);
    letter-spacing: 0.2em;
    text-transform: uppercase;
    animation: button-pulse 2.6s ease-in-out infinite;
    transition:
      transform 0.2s,
      background 0.2s;

    :global(svg) {
      width: 18px;
      height: 18px;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.8;
      stroke-linecap: round;
      stroke-linejoin: round;
      transition: transform 0.25s;
    }
  }

  .primary-button.is-wide {
    width: 100%;
  }

  .primary-button[data-size='large'] {
    width: 100%;
    height: 52px;
    gap: 14px;
    padding: 0;
    font-size: 15px;
    letter-spacing: 0.24em;

    :global(svg) {
      width: 20px;
      height: 20px;
    }
  }

  .primary-button[data-size='small'] {
    height: 36px;
    gap: 10px;
    padding: 0 16px;
    border-radius: var(--radius-s);
    font-size: 12px;
    letter-spacing: 0.16em;

    :global(svg) {
      width: 16px;
      height: 16px;
    }
  }

  /* invisible hit area: the small button is 36 px tall, the tap target stays 44 px */
  .primary-button[data-size='small']::before {
    content: '';
    position: absolute;
    inset: -4px 0;
  }

  .primary-button:focus-visible {
    outline: 2px solid var(--text-strong);
    outline-offset: 3px;
  }

  @keyframes button-pulse {
    0%,
    100% {
      box-shadow:
        0 0 14px color-mix(in srgb, var(--red-glow) 50%, transparent),
        0 0 34px color-mix(in srgb, var(--red-deep) 30%, transparent);
    }

    50% {
      box-shadow:
        0 0 22px color-mix(in srgb, var(--red-glow) 70%, transparent),
        0 0 52px color-mix(in srgb, var(--red-deep) 50%, transparent);
    }
  }

  @keyframes hover-ring {
    from {
      opacity: 1;
      inset: -2px;
    }

    to {
      opacity: 0;
      inset: -14px;
    }
  }

  .primary-button:disabled {
    cursor: not-allowed;
    transform: none;
    background: var(--surface-disabled);
    color: var(--text-faint);
    box-shadow: inset 0 0 0 1px var(--line);
    animation: none;

    .iridescent-border {
      display: none;
    }

    :global(svg) {
      transform: none;
    }
  }

  .primary-button.is-loading,
  .primary-button.is-loading:disabled {
    cursor: progress;
    background: var(--button-loading);
    color: var(--button-loading-text);
    box-shadow: inset 0 0 0 1px var(--red-deep);
  }

  .primary-button.is-success,
  .primary-button.is-success:disabled {
    background: var(--success);
    color: var(--text-strong);
    box-shadow: 0 0 22px color-mix(in srgb, var(--cyan) 60%, transparent);
    cursor: default;
  }

  /* button content while loading */
  .spinner {
    width: 18px;
    height: 18px;
    border-radius: 50%;
    border: 2px solid color-mix(in srgb, var(--text-strong) 25%, transparent);
    border-top-color: var(--text-strong);
    animation: spinner-rotate 0.8s linear infinite;
  }

  @keyframes spinner-rotate {
    to {
      transform: rotate(360deg);
    }
  }

  .loading-dots {
    i {
      font-style: normal;
      animation: loading-dot 1.2s steps(1) infinite;
    }

    i:nth-child(2) {
      animation-delay: 0.2s;
    }

    i:nth-child(3) {
      animation-delay: 0.4s;
    }
  }

  @keyframes loading-dot {
    0%,
    100% {
      opacity: 0.2;
    }

    50% {
      opacity: 1;
    }
  }

  /* hover comes last, so it must not touch the disabled, loading and success states */
  @media (hover: hover) {
    .primary-button:hover:not(:disabled, .is-loading, .is-success) {
      transform: translateY(-1px);
      background: var(--button-hover);

      :global(svg) {
        transform: translateX(4px);
      }

      &::after {
        content: '';
        position: absolute;
        inset: -6px;
        border-radius: var(--radius-l);
        border: 1px solid color-mix(in srgb, var(--red) 53%, transparent);
        animation: hover-ring 1.2s ease-out infinite;
      }
    }
  }
</style>
