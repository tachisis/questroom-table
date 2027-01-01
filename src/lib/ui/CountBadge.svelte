<!--
@component
Red counter of new items. Above 99 shows «99+», zero shows nothing. The parent places it.

**Use for:** a number of unread or new things on an icon, tab or row.

**Not for:** an ordinary count inside a label (the `count` prop of TabButton or CheckboxField).
-->

<script lang="ts">
  import type { HTMLAttributes } from 'svelte/elements'

  type Props = { count: number } & Omit<HTMLAttributes<HTMLSpanElement>, 'class'>

  let { count, ...rest }: Props = $props()
</script>

{#if count > 0}
  <span class="count-badge" data-count={count} {...rest}>{count > 99 ? '99+' : count}</span>
{/if}

<style>
  .count-badge {
    min-width: 18px;
    height: 18px;
    flex: none;
    display: inline-grid;
    box-sizing: border-box;
    place-items: center;
    padding: 0 5px;
    border-radius: var(--radius-pill);
    background: var(--red);
    color: var(--bg);
    font: 600 11px/1 var(--font-mono);
    pointer-events: none;
  }
</style>
