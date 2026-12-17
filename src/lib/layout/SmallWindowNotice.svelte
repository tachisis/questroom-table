<script lang="ts">
  import DialogPanel from '../ui/DialogPanel.svelte'
  import { viewport, MIN_W, MIN_H } from '../viewport/viewport.svelte.ts'

  let { message = 'Вход недоступен' }: { message?: string } = $props()
</script>

<DialogPanel class="small-window-panel" aria-labelledby="stub-title">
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
    <rect x="2.5" y="4" width="19" height="13" rx="1.5"></rect>
    <path d="M8.5 21h7M12 17v4"></path>
    <path d="M6 8.5V7h1.5M18 8.5V7h-1.5M6 12.5V14h1.5M18 12.5V14h-1.5"></path>
  </svg>
  <h2 id="stub-title" class="dialog-title">Нужен экран побольше</h2>
  <p class="dialog-text">
    Questroom Table работает в окне от {MIN_W} × {MIN_H} px. Открой стол на компьютере или большом планшете либо разверни
    окно браузера.
  </p>
  <p class="small-window-size">Сейчас: {viewport.w} × {viewport.h}</p>
  <p class="small-window-lock">{message}</p>
</DialogPanel>

<style>
  :global(.small-window-panel) {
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
