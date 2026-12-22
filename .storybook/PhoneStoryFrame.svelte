<script lang="ts">
  // The width and the background of the phone screen, for pieces that live only inside the phone
  import type { Snippet } from 'svelte'
  import '../src/lib/features/phone/phone.css'

  let { children }: { children?: Snippet } = $props()
</script>

<div class="app phone-story">
  <div class="phone-dialog phone-story-screen">{@render children?.()}</div>
</div>

<style>
  .phone-story {
    min-width: 0;
    min-height: 0;
    height: auto;
    padding: 40px;
  }

  .phone-story-screen {
    width: 370px;
    display: flex;
    overflow: hidden;
    flex-direction: column;
    border-radius: var(--radius-l);
    background: var(--phone-screen);
    font-family: var(--font-text);
  }
</style>
