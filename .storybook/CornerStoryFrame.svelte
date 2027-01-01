<script lang="ts">
  // Presses a corner card to the right, as its place on the site does, so that a folded one keeps its own width
  import type { Snippet } from 'svelte'

  let { children }: { children?: Snippet } = $props()
</script>

<div class="app corner-story-frame">{@render children?.()}</div>

<style>
  .corner-story-frame {
    min-width: 0;
    height: auto;
    min-height: 160px;
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    padding: 40px;
  }
</style>
