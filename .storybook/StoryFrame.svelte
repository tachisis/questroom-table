<script>
  // Gives a story the .app base styles (font, color, resets) without the full-screen scene size.
  let { children } = $props()
</script>

<div class="app story-frame">{@render children?.()}</div>

<style>
  .story-frame {
    min-width: 0;
    min-height: 160px;
    height: auto;
    padding: 40px;
  }
</style>
