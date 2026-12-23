<script lang="ts">
  // The master has no reduced view: only the full table (docs/smartphone.md)
  import DialogPanel from '../ui/DialogPanel.svelte'
  import Icon from '../ui/Icon.svelte'
  import { viewport, MIN_W, MIN_H } from '../viewport/viewport.svelte.ts'
</script>

<DialogPanel class="small-window-panel" data-testid="small-window-notice" aria-labelledby="stub-title">
  <span class="small-window-icon"><Icon name="screen" /></span>
  <h2 id="stub-title" class="dialog-title">Нужен экран побольше</h2>
  <p class="dialog-text">
    Сайт работает в окне от {MIN_W} × {MIN_H} px. Открой стол на компьютере или большом планшете либо разверни окно браузера.
  </p>
  <p class="small-window-size">Сейчас: {viewport.w} × {viewport.h}</p>
  <p class="small-window-lock">Стол недоступен</p>
</DialogPanel>

<style>
  :global(.small-window-panel) {
    width: min(468px, 100%);
    gap: 14px;
    text-align: center;
  }

  .small-window-icon {
    display: flex;
    color: var(--cyan);
    filter: drop-shadow(0 0 8px var(--cyan));

    :global(.icon) {
      width: 44px;
      height: 44px;
      stroke-width: 1.5;
    }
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
