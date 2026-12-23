<script lang="ts">
  // The rules over the table, like the phone: the player does not leave the scene. Mounted while it is open.
  import { onDestroy, onMount } from 'svelte'
  import { listRuleSections, type RuleSection } from '../../repositories/world.ts'
  import { MaterialsFeed } from '../../stores/materials-feed.svelte.ts'
  import { supabase } from '../../supabase/client.ts'
  import BlockTitle from '../../ui/BlockTitle.svelte'
  import IconButton from '../../ui/IconButton.svelte'
  import MaterialsListState from './MaterialsListState.svelte'
  import RulesText from './RulesText.svelte'

  let { isMaster, onclose }: { isMaster: boolean; onclose: () => void } = $props()

  const feed = new MaterialsFeed<RuleSection[]>(() => listRuleSections(supabase))
  const sections = $derived(feed.data ?? [])
  let dialog = $state<HTMLDialogElement>()
  let pressedOutside = false
  const opener = document.activeElement

  onMount(() => {
    dialog?.showModal()
    return feed.start()
  })

  onDestroy(() => {
    // After the dialog leaves the page
    setTimeout(() => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true })
    })
  })

  // The table closes its own panels on Esc: the key must not reach them from under the rules
  function holdEscape(event: KeyboardEvent) {
    if (event.key === 'Escape') event.stopPropagation()
  }
</script>

<!-- A press on the dimmed table closes the rules; the keyboard has Esc and the close button -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<dialog
  class="rules-dialog"
  aria-labelledby="rules-dialog-title"
  data-testid="rules-dialog"
  bind:this={dialog}
  onkeydown={holdEscape}
  {onclose}
  onpointerdown={(event) => (pressedOutside = event.target === dialog)}
  onclick={(event) => {
    // A selection dragged out of the text ends in a click on the table: that is not a close
    if (event.target === dialog && pressedOutside) onclose()
  }}
>
  <div class="rules-dialog-panel">
    <span class="iridescent-border" aria-hidden="true"></span>
    <header>
      <BlockTitle id="rules-dialog-title">Правила</BlockTitle>
      <IconButton icon="close" label="Закрыть правила" data-testid="rules-dialog-close" onclick={onclose} />
    </header>
    <MaterialsListState
      loadingText="Загружаем правила…"
      errorTitle="Правила не загрузились"
      emptyTitle={isMaster ? 'Правил пока нет' : 'Мастер ещё не записал правила'}
      emptyText={isMaster ? 'Написать их можно в «Материалах», на вкладке «Правила».' : undefined}
      placeholders={false}
      loaded={feed.data !== null}
      failed={feed.failed}
      empty={sections.length === 0}
      onretry={feed.retry}
    >
      <RulesText {sections} />
    </MaterialsListState>
  </div>
</dialog>

<style>
  .rules-dialog {
    position: fixed;
    inset: 0;
    width: 100%;
    max-width: none;
    height: 100%;
    max-height: none;
    margin: 0;
    padding: 0;
    border: 0;
    background: none;
    color: var(--text);
    font: 400 13px/1.45 var(--font-text);
  }

  .rules-dialog[open] {
    display: grid;
    place-items: center;
  }

  .rules-dialog::backdrop {
    background: color-mix(in srgb, var(--bg) 65%, transparent);
    backdrop-filter: blur(3px);
  }

  .rules-dialog-panel {
    position: relative;
    width: min(1040px, 100vw - 64px);
    height: min(720px, 100vh - 64px);
    display: flex;
    flex-direction: column;
    gap: 16px;
    padding: 20px 24px 24px;
    border-radius: var(--radius-l);
    background: var(--bg);
    box-shadow:
      0 0 22px color-mix(in srgb, var(--cyan) 18%, transparent),
      0 30px 80px var(--shadow-depth);

    > .iridescent-border {
      opacity: 0.25;
      animation: none;

      --angle: 200deg;
    }

    header {
      flex: none;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
    }
  }
</style>
