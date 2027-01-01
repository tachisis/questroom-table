<!--
@component
Wrapping row of Pill items.

**Use for:** the container of every Pill.

**Not for:** a row that scrolls sideways (HorizontalScroller).
-->

<script lang="ts">
  import type { Snippet } from 'svelte'
  import type { HTMLAttributes } from 'svelte/elements'

  let { children, ...rest }: { children?: Snippet } & Omit<HTMLAttributes<HTMLUListElement>, 'class'> = $props()
</script>

<ul class="pill-list" {...rest}>{@render children?.()}</ul>

<style>
  .pill-list {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
</style>
