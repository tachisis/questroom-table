<script>
  // Scene shared by screens: background effects, logo, ticker.
  // On a small window the content is replaced by the stub (state 8), but the caller stays mounted.
  import NewsTicker from './NewsTicker.svelte'
  import DialogPanel from './DialogPanel.svelte'
  import { viewport, isWindowTooSmall, MIN_W, MIN_H } from './viewport.svelte.js'

  let { leaving = false, children } = $props()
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

  <div class="logo">
    <span class="logo-frame">
      <span class="logo-corner top-left" aria-hidden="true"></span><span
        class="logo-corner top-right"
        aria-hidden="true"
      ></span><span class="logo-corner bottom-left" aria-hidden="true"></span><span
        class="logo-corner bottom-right"
        aria-hidden="true"
      ></span>
      <h1 class="logo-text">Квеструм</h1>
    </span>
  </div>

  <div class="stage">
    {#if isWindowTooSmall()}
      <DialogPanel class="small-window-stub" aria-labelledby="stub-title">
        <svg
          class="small-window-icon"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.5"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <rect x="2.5" y="4" width="19" height="13" rx="1.5"></rect><path d="M8.5 21h7M12 17v4"></path><path
            d="M6 8.5V7h1.5M18 8.5V7h-1.5M6 12.5V14h1.5M18 12.5V14h-1.5"
          ></path>
        </svg>
        <h2 id="stub-title" class="dialog-title">Нужен экран побольше</h2>
        <p class="dialog-text">
          Questroom Table работает в окне от {MIN_W} × {MIN_H} px. Открой стол на компьютере или большом планшете либо разверни
          окно браузера.
        </p>
        <p class="small-window-size">Сейчас: {viewport.w} × {viewport.h}</p>
        <p class="small-window-lock">Вход недоступен</p>
      </DialogPanel>
    {:else}
      {@render children?.()}
    {/if}
  </div>

  <NewsTicker />
</main>

<style>
  /* logo */
  .logo {
    position: absolute;
    top: 36px;
    left: 50%;
    transform: translateX(-50%);
    z-index: 4;
    display: flex;
    align-items: center;
    gap: 22px;
  }

  .logo-frame {
    position: relative;
    display: inline-block;
    padding: 14px 36px;
  }

  .logo-corner {
    position: absolute;
    width: 22px;
    height: 22px;
    border: 0 solid var(--red);
    filter: drop-shadow(0 0 6px var(--red));
    animation: logo-corner-flicker 7s linear infinite;
    pointer-events: none;
  }

  .logo-corner.top-left {
    top: 0;
    left: 0;
    border-top-width: 4px;
    border-left-width: 4px;
  }

  .logo-corner.top-right {
    top: 0;
    right: 0;
    border-top-width: 4px;
    border-right-width: 4px;
  }

  .logo-corner.bottom-left {
    bottom: 0;
    left: 0;
    border-bottom-width: 4px;
    border-left-width: 4px;
  }

  .logo-corner.bottom-right {
    bottom: 0;
    right: 0;
    border-bottom-width: 4px;
    border-right-width: 4px;
  }

  @keyframes logo-corner-flicker {
    0%,
    30%,
    32.5%,
    34%,
    71%,
    73%,
    100% {
      opacity: 1;
    }
    31%,
    33% {
      opacity: 0.25;
    }
    72% {
      opacity: 0.35;
    }
  }

  .logo-text {
    margin: 0;
    padding-left: 0.1em;
    font: 600 76px/1 var(--font-display);
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--text-strong);
  }

  /* "window too small" stub */
  .app.is-window-too-small {
    min-width: 0;
    min-height: 0;
  }

  .app.is-window-too-small .logo {
    top: 28px;
    max-width: calc(100% - 32px);
  }

  .app.is-window-too-small .logo-text {
    font-size: clamp(34px, 9vw, 76px);
  }

  .app.is-window-too-small .stage {
    top: clamp(96px, 18vh, 140px);
    padding: 12px 16px;
  }

  .stage :global(.small-window-stub) {
    width: min(468px, 100%);
    gap: 14px;
    text-align: center;
  }

  .small-window-icon {
    width: 44px;
    height: 44px;
    color: var(--cyan);
    filter: drop-shadow(0 0 8px var(--cyan));
  }

  .small-window-size {
    margin: 0;
    font: 500 12px/1.4 var(--font-mono);
    letter-spacing: 0.16em;
    text-transform: uppercase;
    color: var(--cyan-text);
  }

  .small-window-lock {
    margin: 0;
    font: 500 11px/1.4 var(--font-mono);
    letter-spacing: 0.2em;
    text-transform: uppercase;
    color: var(--text-muted);
  }
</style>
