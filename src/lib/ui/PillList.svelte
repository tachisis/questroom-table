<script lang="ts">
  // Wrapping row of Pill items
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
