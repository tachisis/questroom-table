<script lang="ts">
  // A full-width strip for absolutely positioned pieces of a page, such as the inner header
  import type { Snippet } from 'svelte'

  let { children }: { children?: Snippet } = $props()
</script>

<div class="app wide-story-frame">{@render children?.()}</div>

<style>
  .wide-story-frame {
    position: relative;
    width: 100%;
    min-width: 1280px;
    height: 120px;
    min-height: 0;
  }
</style>
