<script lang="ts">
  // A tab of «Материалы»: the names of the sections and the buttons of the open one, and the block under them.
  // On a big window the row stands above the block, on a smartphone inside it (docs/materials.md, section 2).
  // The markup is the same in both, so a rotated screen keeps what has been typed.
  import type { Snippet } from 'svelte'
  import { isWindowTooSmall } from '../../viewport/viewport.svelte.ts'

  interface Props {
    tabs: Snippet
    // The buttons on the right of the row
    tools?: Snippet
    children: Snippet
    element?: HTMLElement
  }
  let { tabs, tools, children, element = $bindable() }: Props = $props()
  const isCompact = $derived(isWindowTooSmall())
</script>

<div class="materials-section" class:materials-pane={isCompact} bind:this={element}>
  {#if isCompact}<span class="iridescent-border" aria-hidden="true"></span>{/if}
  <header class="materials-head">
    {@render tabs()}
    {@render tools?.()}
  </header>
  <div class="materials-body" class:materials-pane={!isCompact}>
    {#if !isCompact}<span class="iridescent-border" aria-hidden="true"></span>{/if}
    {@render children()}
  </div>
</div>
