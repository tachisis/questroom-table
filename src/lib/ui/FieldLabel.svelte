<!--
@component
Mono caption: name on the left, optional context on the right. A `<b>` inside is highlighted in cyan: «выбрано · <b>3</b>».

**Use for:** the caption of a field, legend or term.

**Not for:** the heading of a block (BlockTitle).
-->

<script lang="ts">
  import type { Snippet } from 'svelte'
  import type { HTMLAttributes } from 'svelte/elements'

  type Props = {
    as?: 'span' | 'label' | 'p' | 'h2' | 'h3' | 'dt' | 'legend' | 'small'
    for?: string
    /** info: the whole label in cyan («Ожидание» on the waiting screen); alert: in red */
    tone?: 'muted' | 'info' | 'alert'
    /** long text may wrap; by default the label stays on one line */
    wrap?: boolean
    children?: Snippet
  } & Omit<HTMLAttributes<HTMLElement>, 'class'>

  let { as = 'span', tone = 'muted', wrap = false, children, ...rest }: Props = $props()
</script>

<svelte:element this={as} class="field-label" class:is-wrapping={wrap} data-tone={tone} {...rest}>
  {@render children?.()}
</svelte:element>

<style>
  .field-label {
    min-width: 0;
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
    margin: 0;
    padding: 0;
    color: var(--text-muted);
    font: 500 11px/1.2 var(--font-mono);
    letter-spacing: 0.1em;
    text-transform: uppercase;
    white-space: nowrap;

    :global(b) {
      color: var(--cyan-text);
      font-weight: 500;
    }
  }

  .field-label[data-tone='info'] {
    color: var(--cyan-text);
  }

  .field-label[data-tone='alert'] {
    color: var(--red-text);
  }

  .field-label.is-wrapping {
    white-space: normal;
  }
</style>
