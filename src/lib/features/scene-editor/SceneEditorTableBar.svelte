<script lang="ts">
  // Bottom bar of the editor page: what is on the game table right now
  import SceneEditorIcon from './SceneEditorIcon.svelte'
  import { sceneEditorTableStatus as status } from './table-status.svelte.ts'

  const isLive = $derived(!!status.activeTitle)
  const text = $derived.by(() => {
    if (!status.loaded) return 'Состояние стола станет доступно после подключения.'
    if (!isLive) return 'Сцена не запущена. Запусти готовую сцену отсюда или со стола.'
    const parts = [
      `«${status.activeTitle}»`,
      status.mapLabel ? `карта «${status.mapLabel}»` : 'без карты',
      status.totalPhotos ? `фото видят ${status.visiblePhotos} из ${status.totalPhotos}` : 'без фото',
      status.npcNames.length ? `NPC: ${status.npcNames.join(', ')}` : 'без NPC',
    ]
    return parts.join(' · ')
  })
</script>

<footer
  class="scene-editor-table-bar"
  class:is-empty={!isLive}
  data-testid="scene-editor-table-bar"
  data-live={isLive}
  aria-label="Состояние стола"
>
  <span class="scene-editor-table-bar-tag"><b aria-hidden="true"></b>{isLive ? 'На столе' : 'Стол пуст'}</span>
  <p class="scene-editor-table-bar-text" title={text}>{text}</p>
  {#if isLive && status.editingActive}
    <span class="scene-editor-table-bar-hint"><SceneEditorIcon name="sync" />правки сразу на столе</span>
  {/if}
</footer>

<style>
  .scene-editor-table-bar {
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
  }

  .scene-editor-table-bar.is-empty {
    border-top-color: var(--line);

    .scene-editor-table-bar-tag {
      background: var(--surface-disabled);
      box-shadow: inset 0 0 0 1px var(--line);
      color: var(--text-2);

      b {
        background: var(--text-muted);
      }
    }

    .scene-editor-table-bar-text {
      color: var(--text-muted);
    }
  }

  .scene-editor-table-bar-tag {
    flex: none;
    min-width: 148px;
    display: flex;
    align-items: center;
    justify-content: center;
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

  .scene-editor-table-bar-text {
    flex: 1;
    min-width: 0;
    align-self: center;
    margin: 0;
    padding: 0 28px;
    overflow: hidden;
    color: var(--text);
    font: 400 13px/1.4 var(--font-mono);
    letter-spacing: 0.04em;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .scene-editor-table-bar-hint {
    flex: none;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 18px;
    border-left: 1px solid var(--line);
    color: var(--cyan-text);
    font: 500 13px/1 var(--font-mono);
    letter-spacing: 0.1em;
    text-transform: uppercase;
    white-space: nowrap;

    :global(.scene-editor-icon) {
      width: 14px;
      height: 14px;
    }
  }
</style>
