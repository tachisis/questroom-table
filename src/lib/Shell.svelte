<script>
  // Scene shared by screens: background effects, logo, ticker.
  // On a small window the content is replaced by the stub (state 8), but the caller stays mounted.
  import Ticker from './Ticker.svelte'
  import { viewport, isSmall, MIN_W, MIN_H } from './viewport.svelte.js'

  let { leaving = false, children } = $props()
</script>

<main class="app" class:is-small={isSmall()} class:is-leaving={leaving}>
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
    {#if isSmall()}
      <section class="panel stub" aria-labelledby="stub-title">
        <span class="irid" aria-hidden="true"></span>
        <svg class="stub-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="4" width="19" height="13" rx="1.5"></rect><path d="M8.5 21h7M12 17v4"></path><path d="M6 8.5V7h1.5M18 8.5V7h-1.5M6 12.5V14h1.5M18 12.5V14h-1.5"></path></svg>
        <h2 id="stub-title" class="title">Нужен экран побольше</h2>
        <p class="sub">Questroom Table работает в окне от {MIN_W} × {MIN_H} px. Открой стол на компьютере или большом планшете либо разверни окно браузера.</p>
        <p class="stub-size">Сейчас: {viewport.w} × {viewport.h}</p>
        <p class="stub-lock">Вход недоступен</p>
      </section>
    {:else}
      {@render children?.()}
    {/if}
  </div>

  <Ticker />
</main>
