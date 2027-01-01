<!--
@component
Title of a pane or a block: Oswald 16, caps. A `<b>` inside is highlighted in cyan: «Заметки · <b>Игрок 1</b>».

**Use for:** the heading over a block of a pane. `wrap` lets a long title take several lines instead of being cut.

**Not for:** a caption of one field or value (FieldLabel); the title and text inside a DialogPanel (its `.title` and `.sub` classes).
-->

<script lang="ts">
  import type { Snippet } from 'svelte'
  import type { HTMLAttributes } from 'svelte/elements'

  type Props = {
    as?: 'h1' | 'h2' | 'h3' | 'p'
    /** A long title takes several lines instead of being cut */
    wrap?: boolean
    children?: Snippet
  } & Omit<HTMLAttributes<HTMLHeadingElement>, 'class'>

  let { as = 'h2', wrap = false, children, ...rest }: Props = $props()
</script>

<svelte:element this={as} class="block-title" class:is-wrapping={wrap} {...rest}>{@render children?.()}</svelte:element>

<style>
  .block-title {
    min-width: 0;
    margin: 0;
    overflow: hidden;
    color: var(--text-title);
    font: 500 16px/1.2 var(--font-display);
    letter-spacing: 0.08em;
    text-overflow: ellipsis;
    text-transform: uppercase;
    white-space: nowrap;

    :global(b) {
      color: var(--cyan-text);
      font-weight: 500;
    }
  }

  .block-title.is-wrapping {
    overflow-wrap: anywhere;
    white-space: normal;
  }
</style>
