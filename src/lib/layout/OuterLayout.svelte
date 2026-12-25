<script lang="ts">
  // Animated layout for the login screen and the page «О проекте».
  import type { Snippet } from 'svelte'
  import NewsTicker from '../ui/NewsTicker.svelte'
  import GameLogo from '../ui/GameLogo.svelte'
  import { isWindowTooSmall } from '../viewport/viewport.svelte.ts'

  let {
    leaving = false,
    aboutLink = true,
    children,
  }: { leaving?: boolean; aboutLink?: boolean; children?: Snippet } = $props()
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
    {@render children?.()}
  </div>

  <NewsTicker {aboutLink} />
</main>

<style>
  /* a smartphone: everything shrinks to the width, and a tall panel scrolls between the logo and the ticker */
  .app.is-window-too-small {
    min-width: 0;
    height: 100dvh;
    min-height: 0;

    :global(.game-logo) {
      top: 28px;
      max-width: calc(100% - 32px);
    }

    :global(.game-logo-text) {
      font-size: clamp(34px, 9vw, 76px);
    }

    .stage {
      top: clamp(96px, 18vh, 140px);
      overflow: hidden auto;

      /* the panel may not stretch the column wider than the screen */
      grid-template-columns: minmax(0, 1fr);
      place-items: safe center;
      padding: 12px 16px;
    }

    :global(.dialog-panel) {
      padding: 22px 18px 20px;
    }
  }

  /* a smartphone on its side */
  @media (height <= 480px) {
    .app.is-window-too-small {
      :global(.game-logo) {
        top: 10px;
      }

      :global(.game-logo-frame) {
        padding: 4px 16px;
      }

      :global(.game-logo-text) {
        font-size: 28px;
      }

      .stage {
        top: 56px;
      }
    }
  }
</style>
