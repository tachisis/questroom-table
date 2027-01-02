<!--
@component
Instead of the whole site in a tab «Глазами игрока» that cannot show what the player sees: why, and «Закрыть».

**Use for:** only App, when `auth.viewProblem` is set.

**Not for:** a lost connection (ConnectionStrip), an error inside a section (NoticeBox).
-->

<script lang="ts">
  import DialogPanel from '../ui/DialogPanel.svelte'
  import SecondaryButton from '../ui/SecondaryButton.svelte'
  import type { ViewProblem } from './view-as.ts'

  interface Props {
    problem: ViewProblem
    onclose: () => void
  }

  let { problem, onclose }: Props = $props()
</script>

<div class="view-as-notice">
  <DialogPanel
    class="view-as-notice-panel"
    data-testid="view-as-notice"
    data-problem={problem}
    aria-labelledby="view-as-notice-title"
  >
    {#if problem === 'no-player'}
      <h2 id="view-as-notice-title" class="dialog-title">Этого игрока нет в игре</h2>
      <p class="dialog-text">Его убрали из игры или адрес неверный. Посмотреть на сайт его глазами нельзя.</p>
    {:else}
      <h2 id="view-as-notice-title" class="dialog-title">Просмотр не работает</h2>
      <p class="dialog-text">
        База отвечает как мастеру, а не как игроку. Скорее всего, на неё не поставили миграцию, которая нужна этой
        версии сайта.
      </p>
    {/if}
    <SecondaryButton data-testid="view-as-notice-close" onclick={onclose}>Закрыть</SecondaryButton>
  </DialogPanel>
</div>

<style>
  .view-as-notice {
    box-sizing: border-box;
    height: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 16px;
  }

  :global(.view-as-notice-panel) {
    width: min(468px, 100%);
    text-align: center;
  }
</style>
