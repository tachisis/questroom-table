<!--
@component
Compact secondary action: 32 px, no caps. A link when `href` is given. `tone`: default, danger (destructive), confirm (second press of a destructive action).

**Use for:** save-as, cancel, «+ Новая сцена», «Выйти» and other actions beside the main one.

**Not for:** the main action (PrimaryButton); removing with a question (ConfirmButton); an icon alone (IconButton).
-->

<script lang="ts">
  import type { Snippet } from 'svelte'
  import type { HTMLAnchorAttributes, HTMLButtonAttributes } from 'svelte/elements'

  type Tone = 'default' | 'danger' | 'confirm'
  type Props = {
    tone?: Tone
    plain?: boolean
    wide?: boolean
    children?: Snippet
  } & (({ href: string } & HTMLAnchorAttributes) | ({ href?: undefined } & HTMLButtonAttributes))

  let { tone = 'default', plain = false, wide = false, children, ...rest }: Props = $props()
</script>

{#if rest.href !== undefined}
  <a
    class="secondary-button"
    class:is-wide={wide}
    class:is-plain={plain}
    data-tone={tone}
    {...rest as HTMLAnchorAttributes}
  >
    {@render children?.()}
  </a>
{:else}
  <button
    class="secondary-button"
    class:is-wide={wide}
    class:is-plain={plain}
    data-tone={tone}
    type="button"
    {...rest as HTMLButtonAttributes}
  >
    {@render children?.()}
  </button>
{/if}

<style>
  .secondary-button {
    position: relative;
    flex: none;
    height: 32px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    padding: 0 12px;
    border: 0;
    border-radius: var(--radius-s);
    background: color-mix(in srgb, var(--bg) 80%, transparent);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--text-2) 25%, transparent);
    color: var(--text-2);
    cursor: pointer;
    font: 500 13px/1 var(--font-text);
    text-decoration: none;
    white-space: nowrap;
    transition:
      box-shadow 0.2s,
      color 0.2s,
      background 0.2s;

    :global(svg) {
      flex: none;
      width: 16px;
      height: 16px;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.8;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
  }

  /* the hit area reaches 44 px in height */
  .secondary-button:not(.is-plain)::after {
    position: absolute;
    inset: -6px 0;
    content: '';
  }

  .secondary-button.is-wide {
    width: 100%;
  }

  .secondary-button[data-tone='danger'] {
    color: var(--red-text);
  }

  .secondary-button[data-tone='confirm'] {
    background: var(--surface-selected);
    box-shadow:
      inset 0 0 0 1px var(--red),
      0 0 14px color-mix(in srgb, var(--red-glow) 40%, transparent);
    color: var(--text-strong);
  }

  .secondary-button:focus-visible {
    outline: 2px solid var(--cyan);
    outline-offset: 2px;
  }

  .secondary-button:disabled {
    background: color-mix(in srgb, var(--surface-disabled) 80%, transparent);
    box-shadow: inset 0 0 0 1px var(--line);
    color: var(--text-faint);
    cursor: default;
  }

  .secondary-button.is-plain {
    height: 48px;
    gap: 10px;
    background: transparent;
    box-shadow: none;
    font-size: 14px;

    :global(svg) {
      width: 20px;
      height: 20px;
    }
  }

  @media (hover: hover) {
    .secondary-button.is-plain:hover:not(:disabled) {
      text-decoration: underline;
    }

    .secondary-button:hover:not(:disabled, .is-plain) {
      background: color-mix(in srgb, var(--surface-disabled) 90%, transparent);
      box-shadow:
        inset 0 0 0 1px var(--cyan),
        0 0 12px color-mix(in srgb, var(--cyan) 20%, transparent);
      color: var(--text-strong);
    }

    .secondary-button[data-tone='danger']:hover:not(:disabled, .is-plain),
    .secondary-button[data-tone='confirm']:hover:not(:disabled, .is-plain) {
      box-shadow:
        inset 0 0 0 1px var(--red),
        0 0 12px color-mix(in srgb, var(--red) 25%, transparent);
    }
  }
</style>
