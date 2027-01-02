<script lang="ts">
  // The scene line at the bottom of the table. The master edits it in place, everyone sees the text.
  import { onDestroy, untrack } from 'svelte'
  import { auth } from '../../stores/auth.svelte.ts'
  import { gameTable } from '../../stores/game-table.svelte.ts'
  import { tableState } from '../../stores/table-state.svelte.ts'
  import HorizontalScroller from '../../ui/HorizontalScroller.svelte'
  import Icon from '../../ui/Icon.svelte'
  import { NoteDraft } from './note-draft.svelte.ts'

  const isMaster = $derived(auth.profileId === 'master')
  const sceneId = $derived(tableState.activeSceneId)
  const isLimited = $derived(!!gameTable.activeScene?.scene.player_ids)

  let field = $state<HTMLTextAreaElement | null>(null)

  const line = new NoteDraft(
    (id, value) => gameTable.saveSceneLine(id, value),
    (error) => gameTable.reportError(error),
    { canSend: () => auth.canSendAs('master') },
  )

  $effect(() => {
    void auth.reconnections
    untrack(() => void line.flush())
  })

  $effect(() => {
    line.sync(isMaster ? sceneId : null, tableState.sceneLineText)
  })

  onDestroy(() => void line.dispose())

  function submitOnEnter(event: KeyboardEvent) {
    // One line of text: Enter saves instead of breaking the line
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      void line.flush()
    }
  }
</script>

<div class="scene-line" role="region" aria-label="Текст сцены" data-testid="scene-line">
  <span class="scene-line-tag"><b aria-hidden="true"></b>Сцена</span>
  {#if !tableState.loaded && auth.connectionError}
    <p class="scene-line-text is-muted">Текст сцены загрузится, когда связь вернётся.</p>
  {:else if gameTable.isSceneLoading}
    <p class="scene-line-text"></p>
  {:else if !sceneId}
    <p class="scene-line-text is-muted">
      {isMaster ? 'Сцена не запущена. Текст сцены появится после запуска.' : 'Мастер готовит сцену…'}
    </p>
  {:else if isMaster}
    <label class="scene-line-label" for="scene-line-field">
      {isLimited ? 'Текст сцены для тех, кто играет' : 'Текст сцены для всех'}
    </label>
    <HorizontalScroller {field} content={line.value}>
      <textarea
        bind:this={field}
        id="scene-line-field"
        class="scene-line-field"
        rows="1"
        placeholder="Напиши, что происходит в сцене"
        value={line.value}
        readonly={auth.connectionError !== null}
        oninput={(event) => line.input(event.currentTarget.value)}
        onblur={() => void line.flush()}
        onkeydown={submitOnEnter}
        data-testid="scene-line-field"></textarea>
    </HorizontalScroller>
    <span class="scene-line-hint">
      <Icon name="pencil" />
      {isLimited ? 'Видят участники' : 'Видят все'}
    </span>
  {:else}
    <HorizontalScroller>
      <p class="scene-line-text" class:is-muted={!tableState.sceneLineText} data-testid="scene-line-text">
        {tableState.sceneLineText || 'Мастер пока ничего не написал.'}
      </p>
    </HorizontalScroller>
  {/if}
</div>

<style>
  .scene-line {
    position: absolute;
    z-index: 4;
    right: 0;
    bottom: 0;
    left: 0;
    height: 52px;
    display: flex;
    align-items: stretch;
    border-top: 1px solid var(--red-deep);
    background: color-mix(in srgb, var(--bg) 90%, transparent);

    :global(.horizontal-scroller) {
      flex: 1;
    }

    :global(.horizontal-scroller-view) {
      scrollbar-width: none;
    }
  }

  .scene-line:focus-within {
    box-shadow: inset 0 0 0 1px var(--cyan);
  }

  .scene-line-tag {
    flex: none;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 0 18px;
    background: var(--red-deep);
    color: var(--text-strong);
    font: 600 13px/1 var(--font-mono);
    letter-spacing: 0.16em;
    text-transform: uppercase;

    b {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--text-strong);
    }
  }

  .scene-line-text {
    align-self: center;
    margin: 0;
    padding: 8px 28px;
    color: var(--text);
    font: 400 15px/1.4 var(--font-mono);
    white-space: nowrap;
  }

  .scene-line-text.is-muted {
    color: var(--text-muted);
  }

  .scene-line-label {
    position: absolute;
    overflow: hidden;
    width: 1px;
    height: 1px;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  .scene-line-field {
    min-width: 0;
    height: 21px;
    flex: 1;
    align-self: center;
    overflow: auto hidden;
    margin: 0 28px;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--text);
    font: 400 15px/1.4 var(--font-mono);
    white-space: nowrap;
    outline: none;
    resize: none;
    scrollbar-width: none;
  }

  .scene-line-field::placeholder {
    color: var(--text-faint);
  }

  .scene-line-hint {
    flex: none;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 18px;
    border-left: 1px solid var(--line);
    color: var(--text-2);
    font: 500 13px/1 var(--font-mono);
    letter-spacing: 0.1em;
    text-transform: uppercase;
    white-space: nowrap;

    :global(.icon) {
      width: 14px;
      height: 14px;
      color: var(--text-muted);
    }
  }
</style>
