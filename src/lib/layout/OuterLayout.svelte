<script lang="ts">
  // Animated layout for the login screen.
  import type { Snippet } from 'svelte'
  import NewsTicker from '../ui/NewsTicker.svelte'
  import GameLogo from '../ui/GameLogo.svelte'
  import SmallWindowNotice from './SmallWindowNotice.svelte'
  import { isWindowTooSmall } from '../viewport/viewport.svelte.ts'

  let { leaving = false, children }: { leaving?: boolean; children?: Snippet } = $props()
</script>

<main class="app" class:is-window-too-small={isWindowTooSmall()} class:is-leaving={leaving}>
  <div class="camera-shake" aria-hidden="true"><div class="scene-image"></div></div>
  <div class="scene-layer sign-blackout-left" aria-hidden="true"></div>
  <div class="scene-layer sign-blackout-right" aria-hidden="true"></div>
  <div class="scene-layer sign-glow-left" aria-hidden="true"></div>
  <div class="scene-layer lightning" aria-hidden="true"></div>
  <div class="scene-layer vignette" aria-hidden="true"></div>
  <div class="scene-layer scanlines" aria-hidden="true"></div>
  <div class="scene-layer film-grain" aria-hidden="true"></div>
  <div class="scene-layer transition-flash" aria-hidden="true"></div>

  <GameLogo />

  <div class="stage">
    {#if isWindowTooSmall()}
      <SmallWindowNotice />
    {:else}
      {@render children?.()}
    {/if}
  </div>

  <NewsTicker />
</main>

<style>
  /* "window too small" stub */
  .app.is-window-too-small {
    min-width: 0;
    min-height: 0;
  }

  .app.is-window-too-small :global(.game-logo) {
    top: 28px;
    max-width: calc(100% - 32px);
  }

  .app.is-window-too-small :global(.game-logo-text) {
    font-size: clamp(34px, 9vw, 76px);
  }

  .app.is-window-too-small .stage {
    top: clamp(96px, 18vh, 140px);
    padding: 12px 16px;
  }
</style>
