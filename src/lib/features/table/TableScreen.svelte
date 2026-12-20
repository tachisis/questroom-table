<script lang="ts">
  // The game table: character on the left, the scene in the centre, rolls on the right.
  // The page shell belongs to InnerLayout, the scene line at the bottom is TableSceneLine (passed by App).
  // Behaviour: docs/game-table.md
  import './table.css'
  import { onDestroy, untrack } from 'svelte'
  import { NAMES } from '../../auth/profiles.ts'
  import { auth } from '../../stores/auth.svelte.ts'
  import { gameTable, initGameTable, syncActiveScene } from '../../stores/game-table.svelte.ts'
  import { initPresence } from '../../stores/presence.svelte.ts'
  import { initTableState, tableState } from '../../stores/table-state.svelte.ts'
  import SecondaryButton from '../../ui/SecondaryButton.svelte'
  import { ImageProcessingError, prepareImage } from '../scene-editor/image-processing.ts'
  import TableCharacterPane from './TableCharacterPane.svelte'
  import TableMasterPanel, { type MasterPanelTab } from './TableMasterPanel.svelte'
  import TablePhotoStrip from './TablePhotoStrip.svelte'
  import TableRollsPane from './TableRollsPane.svelte'
  import TableWaitingView from './TableWaitingView.svelte'
  import { throwD20 } from './dice.ts'
  import { TableAssetUrls } from './table-assets.svelte.ts'

  // Same limits as in the scene editor (docs/decisions.md, 2026-12-15)
  const PHOTO_IMAGE_LIMIT = { maxBytes: 51_200, maxDimension: 1920 }
  const END_CONFIRM_MS = 4000

  const profileId = $derived(auth.profileId)
  const isMaster = $derived(profileId === 'master')
  const assets = new TableAssetUrls()

  let openPhotoId = $state<string | null>(null)
  let panelTab = $state<MasterPanelTab | null>(null)
  let rolling = $state(false)
  let endConfirm = $state(false)
  let ending = $state(false)
  let uploading = $state(false)
  let endConfirmTimer: ReturnType<typeof setTimeout> | undefined

  $effect(() => initTableState())

  $effect(() => {
    const id = profileId
    if (!id) return
    return initPresence(id)
  })

  $effect(() => {
    const id = profileId
    if (!id) return
    return initGameTable(id)
  })

  // A new scene, a map switch or a scene line change in table_state: re-read the scene
  $effect(() => {
    const sceneId = tableState.activeSceneId
    void tableState.activeMapId
    void profileId
    untrack(() => syncActiveScene(sceneId))
  })

  onDestroy(() => {
    clearTimeout(endConfirmTimer)
    assets.dispose()
  })

  const sceneActive = $derived(tableState.activeSceneId !== null)
  const data = $derived(
    gameTable.activeScene && gameTable.activeScene.scene.id === tableState.activeSceneId ? gameTable.activeScene : null,
  )
  const selectedMapId = $derived(data?.scene.selected_map_id ?? tableState.activeMapId)
  const selectedMap = $derived(data?.maps.find((map) => map.id === selectedMapId))
  const selectedMapIndex = $derived(data && selectedMap ? data.maps.indexOf(selectedMap) : -1)
  const mapUrl = $derived(assets.url('location-maps', selectedMap?.storage_path))
  // RLS already hides hidden photos from players; the filter keeps an optimistic hide from flashing
  const photos = $derived(data ? data.photos.filter((photo) => isMaster || !photo.hidden) : [])
  const openPhoto = $derived(photos.find((photo) => photo.id === openPhotoId))
  const openPhotoIndex = $derived(openPhoto ? photos.indexOf(openPhoto) : -1)
  const openPhotoUrl = $derived(assets.url('scene-photos', openPhoto?.storage_path))
  const rollerName = $derived(profileId ? NAMES[profileId] : '')

  const mapLabel = $derived.by(() => {
    if (!data) return '…'
    if (!selectedMap) return 'без карты'
    // A player reads only the selected map, so only the master knows how many there are
    return isMaster ? `карта ${selectedMapIndex + 1} из ${data.maps.length}` : selectedMap.label || 'карта'
  })

  // The scene ended or the photo went away (deleted, or hidden from players): close what depended on it
  $effect(() => {
    if (!sceneActive) {
      openPhotoId = null
      panelTab = null
      endConfirm = false
      return
    }
    if (openPhotoId && data && !openPhoto) openPhotoId = null
  })

  function togglePhoto(photoId: string) {
    openPhotoId = openPhotoId === photoId ? null : photoId
  }

  function togglePanel() {
    panelTab = panelTab ? null : 'scene'
  }

  function closeOnEscape(event: KeyboardEvent) {
    if (event.key !== 'Escape') return
    if (openPhotoId) openPhotoId = null
    else if (panelTab) panelTab = null
  }

  async function endScene() {
    clearTimeout(endConfirmTimer)
    if (!endConfirm) {
      endConfirm = true
      endConfirmTimer = setTimeout(() => (endConfirm = false), END_CONFIRM_MS)
      return
    }
    endConfirm = false
    ending = true
    try {
      await gameTable.completeScene()
    } finally {
      ending = false
    }
  }

  async function rollDie() {
    if (rolling) return
    rolling = true
    try {
      const value = await throwD20()
      await gameTable.recordRoll(value)
    } finally {
      rolling = false
    }
  }

  async function addPhoto(file: File) {
    uploading = true
    try {
      const prepared = await prepareImage(file, PHOTO_IMAGE_LIMIT)
      await gameTable.addPhoto(prepared)
    } catch (error) {
      if (error instanceof ImageProcessingError) gameTable.showMessage(error.message)
      else gameTable.reportError(error)
    } finally {
      uploading = false
    }
  }
</script>

<svelte:window onkeydown={closeOnEscape} />

<section
  class="table-screen"
  data-testid="table-screen"
  data-scene-state={sceneActive ? 'active' : 'waiting'}
  aria-label="Игровой стол"
>
  {#if profileId}
    <TableCharacterPane {isMaster} {profileId} {assets} />
  {/if}

  <section class="table-center" aria-label="Сцена">
    <div class="table-scene-header">
      <div class="table-scene-name">
        {#if sceneActive}
          <p class="table-label"><span>Активная сцена · <b>{mapLabel}</b></span></p>
          <h2 class="table-block-title" data-testid="scene-title">{data?.scene.title ?? 'Загружаем сцену…'}</h2>
        {:else}
          <p class="table-label"><span>Сцена · <b>не начата</b></span></p>
          <h2 class="table-block-title">{isMaster ? 'Сцена не запущена' : 'Ждём мастера'}</h2>
        {/if}
      </div>
      {#if isMaster && sceneActive}
        <div class="table-scene-actions">
          <SecondaryButton
            aria-pressed={panelTab !== null}
            data-pressed={panelTab !== null}
            onclick={togglePanel}
            data-testid="master-panel-toggle"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 7h10M18 7h2M4 17h4M12 17h8"></path><circle cx="16" cy="7" r="2"></circle><circle
                cx="10"
                cy="17"
                r="2"
              ></circle>
            </svg>
            Панель мастера
          </SecondaryButton>
          <SecondaryButton
            tone={endConfirm ? 'confirm' : 'danger'}
            disabled={ending}
            onclick={endScene}
            data-testid="end-scene-button"
            data-confirm={endConfirm}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <rect class="table-stop-icon" x="6" y="6" width="12" height="12" rx="1.5"></rect>
            </svg>
            {ending ? 'Завершаем…' : endConfirm ? 'Точно завершить?' : 'Завершить сцену'}
          </SecondaryButton>
        </div>
      {/if}
    </div>

    {#if gameTable.errorMessage}
      <p class="table-error" role="alert" data-testid="table-error">{gameTable.errorMessage}</p>
    {/if}

    <div class="table-stage">
      {#if !sceneActive}
        {#if profileId}<TableWaitingView {isMaster} {profileId} />{/if}
      {:else if openPhoto}
        <div
          class="table-view is-photo"
          role="dialog"
          aria-label="Фото сцены: {openPhoto.caption}"
          data-testid="photo-viewer"
        >
          {#if openPhotoUrl}<img class="table-view-image" src={openPhotoUrl} alt={openPhoto.caption} />{/if}
          <div class="table-view-tag">
            <em>
              Фото {openPhotoIndex + 1} из {photos.length}{#if openPhoto.caption}{' · '}<span>
                  {openPhoto.caption}
                </span>{/if}
            </em>
          </div>
          <button
            type="button"
            class="table-close-button table-view-close"
            aria-label="Закрыть фото"
            title="Закрыть"
            onclick={() => (openPhotoId = null)}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
              <path d="M6 6l12 12M18 6L6 18"></path>
            </svg>
          </button>
        </div>
      {:else}
        <div class="table-view" data-testid="map-view">
          {#if mapUrl}
            <img class="table-view-image" src={mapUrl} alt="Карта: {selectedMap?.label}" />
          {:else if data && !selectedMap}
            <p class="table-view-empty">Карта для этой сцены не выбрана</p>
          {/if}
          {#if selectedMap}
            <div class="table-view-tag">
              <b aria-hidden="true"></b><em>Карта · <span>{selectedMap.label}</span></em>
            </div>
          {/if}
        </div>
      {/if}

      {#if rolling}
        <!-- the 3D die goes here; the content underneath stays visible -->
        <div class="table-die-layer" data-testid="die-layer">
          <div class="table-view-tag table-die-tag">
            <b aria-hidden="true"></b><em>Бросок d20 · <span>{rollerName}</span></em>
          </div>
          <p class="table-die-note" aria-live="polite">Куб падает на стол…</p>
        </div>
      {/if}
    </div>

    {#if sceneActive && data}
      <TablePhotoStrip
        {photos}
        {isMaster}
        {openPhotoId}
        {uploading}
        {assets}
        onopen={togglePhoto}
        onaddphoto={(file) => void addPhoto(file)}
      />
    {/if}

    {#if isMaster && sceneActive && data && panelTab}
      <TableMasterPanel
        tab={panelTab}
        {data}
        {assets}
        ontab={(tab) => (panelTab = tab)}
        onclose={() => (panelTab = null)}
      />
    {/if}
  </section>

  {#if profileId}
    <TableRollsPane {profileId} {rolling} onroll={() => void rollDie()} />
  {/if}
</section>

<style>
  .table-screen {
    height: 100%;
    min-height: 0;
    display: grid;
    grid-template-columns: clamp(272px, 21vw, 320px) minmax(0, 1fr) clamp(248px, 19vw, 300px);
    gap: 16px;
    color: var(--text);
  }

  .table-center {
    position: relative;
    min-width: 0;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .table-scene-header {
    min-height: 36px;
    flex: none;
    display: flex;
    align-items: center;
    gap: 16px;
  }

  .table-scene-name {
    min-width: 0;
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .table-scene-actions {
    flex: none;
    display: flex;
    gap: 8px;

    :global(.secondary-button[data-pressed='true']) {
      background: color-mix(in srgb, var(--surface-disabled) 90%, transparent);
      box-shadow:
        inset 0 0 0 1px var(--cyan),
        0 0 12px color-mix(in srgb, var(--cyan) 20%, transparent);
      color: var(--text-strong);
    }

    .table-stop-icon {
      fill: currentColor;
      stroke: none;
    }
  }

  .table-error {
    position: absolute;
    z-index: 7;
    top: 52px;
    left: 50%;
    max-width: 80%;
    margin: 0;
    padding: 8px 12px;
    background: var(--surface-selected);
    box-shadow:
      inset 0 0 0 1px var(--red),
      0 0 14px color-mix(in srgb, var(--red-glow) 40%, transparent);
    color: var(--red-text);
    font: 400 13px/1.45 var(--font-text);
    transform: translateX(-50%);
  }

  .table-stage {
    position: relative;
    min-height: 0;
    flex: 1;
    display: flex;
    flex-direction: column;
  }

  .table-view {
    position: relative;
    min-height: 0;
    flex: 1;
    overflow: hidden;
    border-radius: 0;
    background: var(--bg);
    box-shadow:
      inset 0 0 0 1px color-mix(in srgb, var(--cyan) 25%, transparent),
      0 30px 80px var(--shadow-depth);
  }

  .table-view-image {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    display: block;
    object-fit: contain;
  }

  .table-view-empty {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    margin: 0;
    color: var(--text-muted);
    font: 500 11px/1.2 var(--font-mono);
    letter-spacing: 0.1em;
    text-transform: uppercase;
  }

  .table-view-tag {
    position: absolute;
    top: 12px;
    left: 12px;
    max-width: calc(100% - 72px);
    display: flex;
    overflow: hidden;
    align-items: center;
    gap: 8px;
    padding: 8px 10px;
    background: color-mix(in srgb, var(--bg) 90%, transparent);
    color: var(--text-2);
    font: 500 11px/1 var(--font-mono);
    letter-spacing: 0.1em;
    text-transform: uppercase;
    white-space: nowrap;

    b {
      width: 6px;
      height: 6px;
      flex: none;
      border-radius: 50%;
      background: var(--red);
      box-shadow: 0 0 6px var(--red);
    }

    em {
      overflow: hidden;
      font-style: normal;
      text-overflow: ellipsis;
    }

    span {
      color: var(--cyan-text);
    }
  }

  .table-view.is-photo {
    .table-view-tag {
      span {
        color: var(--text);
      }
    }
  }

  .table-view-close {
    position: absolute;
    top: 12px;
    right: 12px;
  }

  .table-die-layer {
    position: absolute;
    z-index: 3;
    inset: 0;
    display: grid;
    place-items: center;
    pointer-events: none;
  }

  .table-die-tag {
    left: 50%;
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--red) 40%, transparent);
    transform: translateX(-50%);
  }

  .table-die-note {
    position: absolute;
    bottom: 16px;
    left: 50%;
    margin: 0;
    padding: 8px 10px;
    background: color-mix(in srgb, var(--bg) 90%, transparent);
    color: var(--text-2);
    font: 500 11px/1.2 var(--font-mono);
    letter-spacing: 0.1em;
    text-transform: uppercase;
    white-space: nowrap;
    transform: translateX(-50%);
  }
</style>
