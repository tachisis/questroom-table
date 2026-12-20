<script lang="ts">
  // Compact secondary action: 32 px, Plex Sans 13, no caps. Renders a link when href is given.
  // tone: default, danger (destructive action), confirm (second press of a destructive action)
  import type { Snippet } from 'svelte'
  import type { HTMLAnchorAttributes, HTMLButtonAttributes } from 'svelte/elements'

  type Tone = 'default' | 'danger' | 'confirm'
  type Props = {
    tone?: Tone
    wide?: boolean
    children?: Snippet
  } & (({ href: string } & HTMLAnchorAttributes) | ({ href?: undefined } & HTMLButtonAttributes))

  let { tone = 'default', wide = false, children, ...rest }: Props = $props()
</script>

{#if rest.href !== undefined}
  <a class="secondary-button" class:is-wide={wide} data-tone={tone} {...rest as HTMLAnchorAttributes}>
    {@render children?.()}
  </a>
{:else}
  <button
    class="secondary-button"
    class:is-wide={wide}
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
  .secondary-button::after {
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

  @media (hover: hover) {
    .secondary-button:hover:not(:disabled) {
      background: color-mix(in srgb, var(--surface-disabled) 90%, transparent);
      box-shadow:
        inset 0 0 0 1px var(--cyan),
        0 0 12px color-mix(in srgb, var(--cyan) 20%, transparent);
      color: var(--text-strong);
    }

    .secondary-button[data-tone='danger']:hover:not(:disabled),
    .secondary-button[data-tone='confirm']:hover:not(:disabled) {
      box-shadow:
        inset 0 0 0 1px var(--red),
        0 0 12px color-mix(in srgb, var(--red) 25%, transparent);
    }
  }
</style>
