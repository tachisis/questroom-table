<script>
  // Scene shared by screens: background effects, logo, ticker.
  // On a small window the content is replaced by the stub (state 8), but the caller stays mounted.
  import NewsTicker from './NewsTicker.svelte'
  import DialogPanel from './DialogPanel.svelte'
  import { viewport, isWindowTooSmall, MIN_W, MIN_H } from './viewport.svelte.js'

  let { leaving = false, children } = $props()
</script>

<main class="app" class:is-small={isWindowTooSmall()} class:is-leaving={leaving}>
  <div class="jit" aria-hidden="true"><div class="bg"></div></div>
  <div class="fx cut-l" aria-hidden="true"></div>
  <div class="fx cut-r" aria-hidden="true"></div>
  <div class="fx glow-l" aria-hidden="true"></div>
  <div class="fx flash" aria-hidden="true"></div>
  <div class="fx shade" aria-hidden="true"></div>
  <div class="fx scan" aria-hidden="true"></div>
  <div class="fx grain" aria-hidden="true"></div>
  <div class="fx burst" aria-hidden="true"></div>

  <div class="logo">
    <span class="frame">
      <span class="cn tl" aria-hidden="true"></span><span class="cn tr" aria-hidden="true"></span><span class="cn bl" aria-hidden="true"></span><span class="cn br" aria-hidden="true"></span>
      <h1 class="word">Квеструм</h1>
    </span>
  </div>

  <div class="stage">
    {#if isWindowTooSmall()}
      <DialogPanel class="stub" aria-labelledby="stub-title">
        <svg class="stub-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="4" width="19" height="13" rx="1.5"></rect><path d="M8.5 21h7M12 17v4"></path><path d="M6 8.5V7h1.5M18 8.5V7h-1.5M6 12.5V14h1.5M18 12.5V14h-1.5"></path></svg>
        <h2 id="stub-title" class="title">Нужен экран побольше</h2>
        <p class="sub">Questroom Table работает в окне от {MIN_W} × {MIN_H} px. Открой стол на компьютере или большом планшете либо разверни окно браузера.</p>
        <p class="stub-size">Сейчас: {viewport.w} × {viewport.h}</p>
        <p class="stub-lock">Вход недоступен</p>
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

  .frame {
    position: relative;
    display: inline-block;
    padding: 14px 36px;
  }

  .cn {
    position: absolute;
    width: 22px;
    height: 22px;
    border: 0 solid var(--red);
    filter: drop-shadow(0 0 6px var(--red));
    animation: cn-flick 7s linear infinite;
    pointer-events: none;
  }

  .cn.tl {
    top: 0;
    left: 0;
    border-top-width: 4px;
    border-left-width: 4px;
  }

  .cn.tr {
    top: 0;
    right: 0;
    border-top-width: 4px;
    border-right-width: 4px;
  }

  .cn.bl {
    bottom: 0;
    left: 0;
    border-bottom-width: 4px;
    border-left-width: 4px;
  }

  .cn.br {
    bottom: 0;
    right: 0;
    border-bottom-width: 4px;
    border-right-width: 4px;
  }

  @keyframes cn-flick {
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
      opacity: .25;
    }
    72% {
      opacity: .35;
    }
  }

  .word {
    margin: 0;
    padding-left: .1em;
    font: 600 76px/1 var(--font-display);
    letter-spacing: .1em;
    text-transform: uppercase;
    color: var(--text-strong);
  }

  /* "window too small" stub */
  .app.is-small {
    min-width: 0;
    min-height: 0;
  }

  .app.is-small .logo {
    top: 28px;
    max-width: calc(100% - 32px);
  }

  .app.is-small .word {
    font-size: clamp(34px, 9vw, 76px);
  }

  .app.is-small .stage {
    top: clamp(96px, 18vh, 140px);
    padding: 12px 16px;
  }

  .stage :global(.stub) {
    width: min(468px, 100%);
    gap: 14px;
    text-align: center;
  }

  .stub-ico {
    width: 44px;
    height: 44px;
    color: var(--cyan);
    filter: drop-shadow(0 0 8px var(--cyan));
  }

  .stub-size {
    margin: 0;
    font: 500 12px/1.4 var(--font-mono);
    letter-spacing: .16em;
    text-transform: uppercase;
    color: var(--cyan-text);
  }

  .stub-lock {
    margin: 0;
    font: 500 11px/1.4 var(--font-mono);
    letter-spacing: .2em;
    text-transform: uppercase;
    color: var(--text-muted);
  }
</style>
