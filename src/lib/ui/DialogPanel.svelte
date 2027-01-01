<!--
@component
Panel of a dialog over the scene. `as` picks the element: form on the login screen, section elsewhere. Inside it, `.title` and `.sub` are the panel heading and description.

**Use for:** a standalone panel that is the main content of the screen or of a blocking question.

**Not for:** a window that opens over a section and closes by Esc or a cross (OverlayDialog).
-->

<script lang="ts">
  import type { HTMLAttributes } from 'svelte/elements'

  interface Props extends Omit<HTMLAttributes<HTMLElement>, 'class'> {
    as?: 'section' | 'form'
    err?: boolean
    /** Tighter spacing, when the content barely fits into the window */
    compact?: boolean
    class?: string
  }

  let { as = 'section', err = false, compact = false, class: cls = '', children, ...rest }: Props = $props()
</script>

<svelte:element this={as} class="dialog-panel {cls}" class:is-error={err} class:is-compact={compact} {...rest}>
  <span class="iridescent-border" class:is-red={err} aria-hidden="true"></span>
  {@render children?.()}
</svelte:element>

<style>
  .dialog-panel {
    position: relative;
    width: 468px;
    max-width: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 18px;
    margin: 0;
    padding: 26px 28px 24px;
    border: 0;
    border-radius: var(--radius-l);
    background: var(--surface-panel);
    -webkit-backdrop-filter: blur(6px) saturate(1.1);
    backdrop-filter: blur(6px) saturate(1.1);
    animation: panel-breath 4s ease-in-out infinite;

    :global(.dialog-title) {
      margin: 0;
      font: 500 22px/1.2 var(--font-display);
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: var(--text-title);
      text-align: center;
    }

    :global(.dialog-title.is-info) {
      color: var(--cyan-text);
    }

    :global(.dialog-text) {
      margin: 0;
      max-width: 380px;
      font: 400 14px/1.45 var(--font-text);
      color: var(--text-2);
    }
  }

  .dialog-panel > .iridescent-border {
    animation: none;
  }

  @keyframes panel-breath {
    0%,
    100% {
      box-shadow:
        0 0 22px color-mix(in srgb, var(--cyan) 18%, transparent),
        0 30px 80px var(--shadow-depth);
    }

    50% {
      box-shadow:
        0 0 36px color-mix(in srgb, var(--cyan) 35%, transparent),
        0 30px 80px var(--shadow-depth);
    }
  }

  .dialog-panel.is-compact {
    gap: 14px;
    padding: 20px 28px;
  }

  .dialog-panel.is-error {
    animation: panel-breath-red 4s ease-in-out infinite;
  }

  @keyframes panel-breath-red {
    0%,
    100% {
      box-shadow:
        0 0 22px color-mix(in srgb, var(--red) 18%, transparent),
        0 30px 80px var(--shadow-depth);
    }

    50% {
      box-shadow:
        0 0 36px color-mix(in srgb, var(--red) 35%, transparent),
        0 30px 80px var(--shadow-depth);
    }
  }
</style>
