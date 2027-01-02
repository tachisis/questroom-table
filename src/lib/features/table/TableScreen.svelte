<script lang="ts">
  // The game table: character on the left, the scene in the centre, rolls on the right.
  // The page shell belongs to InnerLayout, the scene line at the bottom is TableSceneLine (passed by App).
  // Behaviour: docs/game-table.md
  import './table.css'
  import { onDestroy, untrack } from 'svelte'
  import { auth } from '../../stores/auth.svelte.ts'
  import {
    gameTable,
    initGameTable,
    syncActiveScene,
    type PhotoTarget,
    type TableShowing,
  } from '../../stores/game-table.svelte.ts'
  import type { PhotoShow } from '../../repositories/game-table.ts'
  import { handouts } from '../../stores/handouts.svelte.ts'
  import { phone } from '../../stores/phone.svelte.ts'
  import { profiles } from '../../stores/profiles.svelte.ts'
  import { initTableMap, syncTableMap, tableMap } from '../../stores/table-map.svelte.ts'
  import { tableState } from '../../stores/table-state.svelte.ts'
  import BlockTitle from '../../ui/BlockTitle.svelte'
  import ConfirmButton from '../../ui/ConfirmButton.svelte'
  import ConnectionWait from '../../ui/ConnectionWait.svelte'
  import CornerLoader from '../../ui/CornerLoader.svelte'
  import FieldLabel from '../../ui/FieldLabel.svelte'
  import Icon from '../../ui/Icon.svelte'
  import IconButton from '../../ui/IconButton.svelte'
  import NoticeBox from '../../ui/NoticeBox.svelte'
  import SecondaryButton from '../../ui/SecondaryButton.svelte'
  import { isWindowTooSmall } from '../../viewport/viewport.svelte.ts'
  import RulesDialog from '../materials/RulesDialog.svelte'
  import { ImageProcessingError, prepareImage } from '../scene-editor/image-processing.ts'
  import TableCharacterPane from './TableCharacterPane.svelte'
  import TableHandout from './TableHandout.svelte'
  import TableMap from './TableMap.svelte'
  import TableMasterPanel from './TableMasterPanel.svelte'
  import TableNpcStrip from './TableNpcStrip.svelte'
  import TablePhotoStrip from './TablePhotoStrip.svelte'
  import TablePhotoTarget from './TablePhotoTarget.svelte'
  import TableRollRequest from './TableRollRequest.svelte'
  import TableRollsPane from './TableRollsPane.svelte'
  import TableWaitingView from './TableWaitingView.svelte'
  import TableDie from './TableDie.svelte'
  import TableOwnDie from './TableOwnDie.svelte'
  import { loadD20Die, prefersReducedMotion } from './dice.ts'
  import { formatRollLabel } from './format.ts'
  import { tableMapView } from './map-view.svelte.ts'
  import { MasterPanelState } from './master-panel-state.svelte.ts'
  import { flushAllDrafts } from './note-draft.svelte.ts'
  import { ownRoll } from './own-roll.svelte.ts'
  import { describeScenePlayers, outsidersOf } from './scene-players.ts'
  import { TableAssetUrls } from './table-assets.svelte.ts'

  // Same limits as in the scene editor (docs/decisions.md, 2026-12-15)
  const PHOTO_IMAGE_LIMIT = { maxBytes: 51_200, maxDimension: 1920 }
  const END_CONFIRM_MS = 4000

  const profileId = $derived(auth.profileId)
  const isMaster = $derived(profileId === 'master')
  const offline = $derived(auth.connectionError !== null)
  // A player's small window shows the smartphone view: the dice fall there
  const onScreen = $derived(isMaster || !isWindowTooSmall())
  const assets = new TableAssetUrls()

  // What stands in the place of the map here: one of the two at most
  let photoView = $state.raw<{ id: string; automatic: boolean } | null>(null)
  const openPhotoId = $derived(photoView?.id ?? null)
  let openHandoutId = $state<string | null>(null)
  let panelOpen = $state(false)
  const masterPanel = new MasterPanelState(untrack(() => isMaster))
  let settledRollId = $state<string | null>(null)
  let endConfirm = $state(false)
  let ending = $state(false)
  let rulesOpen = $state(false)
  let uploading = $state(false)
  // Chosen files that wait for the answer: this scene or its location
  let chosenPhotos = $state.raw<{ files: File[]; target: Omit<PhotoTarget, 'source'>; locationTitle: string } | null>(
    null,
  )
  let moving = $state(false)
  let showing = $state(false)
  let endConfirmTimer: ReturnType<typeof setTimeout> | undefined

  // The init functions read store state on their first reload: untracked, so a store change does not re-run
  // them and reset the table (a scene started while the table was open stayed on «Загружаем сцену…»)
  $effect(() => {
    const id = profileId
    if (!id) return
    return untrack(() => initGameTable(id))
  })

  $effect(() => {
    const id = profileId
    if (!id) return
    return untrack(() => initTableMap(id))
  })

  // A new scene, a map switch or a scene line change in table_state: re-read the scene
  $effect(() => {
    const sceneId = tableState.activeSceneId
    void tableState.activeMapId
    void profileId
    untrack(() => syncActiveScene(sceneId))
  })

  $effect(ownRoll.open)

  // The smartphone view does not count what the player has seen here
  $effect(() => {
    if (!isMaster && onScreen) gameTable.markStatChangesSeen()
  })

  onDestroy(() => {
    clearTimeout(endConfirmTimer)
    assets.dispose()
    masterPanel.dispose()
  })

  const sceneActive = $derived(tableState.activeSceneId !== null)
  // Whether there is a scene has never been read, and there is no connection to read it with
  const isUnknown = $derived(offline && !tableState.loaded)
  const isLoading = $derived(gameTable.isSceneLoading)
  const isFailed = $derived(!offline && gameTable.isSceneFailed)
  const data = $derived(
    gameTable.activeScene && gameTable.activeScene.scene.id === tableState.activeSceneId ? gameTable.activeScene : null,
  )
  // Empty until it is known
  const sceneTitle = $derived(data?.scene.title ?? tableState.titleOf(tableState.activeSceneId ?? '') ?? '')
  const selectedMapId = $derived(data?.scene.selected_map_id ?? tableState.activeMapId)
  // RLS gives a player only an open map
  const selectedMap = $derived(data?.maps.find((map) => map.id === selectedMapId))
  const mapHidden = $derived(!!selectedMap && !selectedMap.is_open_to_players)
  // After initTableMap, which starts without a map
  $effect(() => {
    void profileId
    const sceneId = data?.scene.id ?? null
    const mapId = selectedMap?.id ?? null
    untrack(() => syncTableMap(sceneId, mapId))
  })
  const mapUrl = $derived(assets.url('location-maps', selectedMap?.storage_path))
  // RLS already hides hidden photos from players; the filter keeps an optimistic hide from flashing
  const photos = $derived(data ? data.photos.filter((photo) => isMaster || !photo.hidden) : [])
  const openPhoto = $derived(photos.find((photo) => photo.id === openPhotoId))
  const openPhotoIndex = $derived(openPhoto ? photos.indexOf(openPhoto) : -1)
  const openPhotoUrl = $derived(openPhoto ? assets.url(openPhoto.bucket, openPhoto.storage_path) : null)
  // The master shows it before the list of handouts is read again here, or has closed it to this player: the map stays
  const openHandout = $derived(handouts.find(openHandoutId))
  const rollerName = $derived(profileId ? profiles.nameOf(profileId) : '')

  // The scene ended or the photo went away (deleted, or hidden from players): close what depended on it
  $effect(() => {
    if (!sceneActive) {
      closeView()
      chosenPhotos = null
      panelOpen = false
      endConfirm = false
      return
    }
    if (photoView && data && (!openPhoto || (photoView.automatic && selectedMap))) photoView = null
  })

  $effect(() => {
    // The table does not tell whose it is: a new thing stays new until the player opens it themselves
    if (openHandout && !openPhoto && onScreen && openHandout.news?.kind !== 'given') handouts.markSeen(openHandout)
  })

  function closeView() {
    photoView = null
    openHandoutId = null
  }

  function openPhotoView(photoId: string, automatic = false) {
    photoView = { id: photoId, automatic }
    openHandoutId = null
  }

  // Derived: a new map or scene line is the same scene, and the panel stays as it is
  const panelSceneId = $derived(tableState.loaded ? tableState.activeSceneId : undefined)
  $effect(() => {
    // Not known yet: a note left from the last visit may belong to this scene
    if (panelSceneId === undefined) return
    const sceneId = panelSceneId
    untrack(() => masterPanel.startScene(sceneId))
  })

  // Also while the panel is closed: a note that was not saved waits in the draft
  $effect(() => {
    const sceneId = data?.scene.id ?? null
    const server = gameTable.sceneNotes
    masterPanel.notes.sync(sceneId, server && server.sceneId === sceneId ? server.content : '')
  })

  // The notes that have waited for the connection
  $effect(() => {
    if (!isMaster) return
    void auth.reconnections
    untrack(() => void masterPanel.notes.flush())
  })

  // «Показать всем»: a new showing opens the photo or the handout here, its end closes it. In between everyone may close it
  // or look at another one. A table opened later joins the showing; coming back from another section does not
  // open the photo again.
  $effect(() => {
    const scene = data?.scene
    if (!scene) return
    const shownPhotoId = scene.shown_photo_id ?? scene.shown_location_photo_id
    const shown: TableShowing | null = shownPhotoId
      ? { kind: 'photo', id: shownPhotoId, at: scene.shown_photo_at }
      : scene.shown_handout_id
        ? { kind: 'handout', id: scene.shown_handout_id, at: scene.shown_handout_at }
        : null
    if (!selectedMap && gameTable.checkFirstPhoto(scene.id) && !shown && photos[0]) {
      openPhotoView(photos[0].id, true)
    }
    const change = gameTable.noteShowing(shown)
    if (!change) return
    if (shown?.kind === 'photo') openPhotoView(shown.id)
    else if (shown) {
      photoView = null
      openHandoutId = shown.id
    } else if (change.previous?.id === untrack(() => openPhotoId ?? openHandoutId)) closeView()
  })

  // «Смотрите сюда» from the master: the map comes back from under a photo or a handout
  let lastMasterPointId: string | undefined
  $effect(() => {
    if (profileId === 'master') return
    const pointId = tableMap.points.find((point) => point.profileId === 'master')?.id
    // Once per point: what is opened while it is still shown stays
    if (!pointId || pointId === lastMasterPointId) return
    lastMasterPointId = pointId
    closeView()
  })

  async function showPhotoToEveryone(photoId: string | null) {
    showing = true
    await gameTable.showPhoto(photoId)
    showing = false
  }

  async function hideHandoutFromEveryone() {
    showing = true
    await gameTable.showHandout(null)
    showing = false
  }

  function togglePhoto(photoId: string) {
    if (openPhotoId === photoId) closeView()
    else openPhotoView(photoId)
  }

  function togglePanel() {
    panelOpen = !panelOpen
  }

  // The button that opens the panel closes it by itself
  function closePanelOutside(event: PointerEvent) {
    // Under the smartphone view the table is hidden: taps there are not taps past the panel
    if (!panelOpen || isWindowTooSmall() || !(event.target instanceof Element)) return
    if (!event.target.closest('.master-panel, [data-toggles-panel]')) panelOpen = false
  }

  function closeOnEscape(event: KeyboardEvent) {
    // Esc under the open phone belongs to the phone
    if (event.key !== 'Escape' || phone.isOpen) return
    if (openPhoto || openHandout) closeView()
    else if (panelOpen) panelOpen = false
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
      // A completed scene no longer accepts the scene line and notes: save what is still being typed first
      if (!(await flushAllDrafts())) return
      await gameTable.completeScene()
    } finally {
      ending = false
    }
  }

  // A player has one open request at most
  const rollRequest = $derived(isMaster ? undefined : gameTable.rollRequests[0])

  // Ahead of the first roll: the die of somebody else must not wait for its code.
  $effect(() => {
    if (onScreen && !prefersReducedMotion()) loadD20Die().catch(() => {})
  })

  // Somebody else's roll: its die falls here too, unless motion is reduced
  const arrivedRoll = $derived(prefersReducedMotion() || !onScreen ? null : gameTable.arrivedRoll)
  // Until that die lies still, the pane must not give the result away
  const fallingRollId = $derived(arrivedRoll && arrivedRoll.id !== settledRollId ? arrivedRoll.id : undefined)

  function choosePhotos(files: File[]) {
    if (!data) return
    chosenPhotos = {
      files,
      target: { sceneId: data.scene.id, locationId: data.scene.location_id },
      locationTitle: data.location?.title ?? '',
    }
  }

  async function addPhotos(source: PhotoTarget['source'], show: PhotoShow) {
    if (!chosenPhotos) return
    const { files, target } = chosenPhotos
    chosenPhotos = null
    uploading = true
    for (const file of files) {
      try {
        const prepared = await prepareImage(file, PHOTO_IMAGE_LIMIT)
        if (!(await gameTable.addPhoto(prepared, { source, ...target }, show))) break
        // One photo is open at a time: the rest go to the strip
        if (show === 'open') show = 'feed'
      } catch (error) {
        // A file that is not a picture does not stop the others
        if (error instanceof ImageProcessingError) gameTable.showMessage(error.message)
        else gameTable.reportError(error)
      }
    }
    uploading = false
  }

  async function movePhotoToLocation(photoId: string) {
    moving = true
    await gameTable.movePhotoToLocation(photoId)
    moving = false
  }
</script>

<!-- Capture: a token on the map keeps its press to itself -->
<svelte:window onkeydown={closeOnEscape} onpointerdowncapture={closePanelOutside} />

<section
  class="table-screen"
  data-testid="table-screen"
  data-scene-state={isFailed ? 'failed' : isLoading ? 'loading' : sceneActive ? 'active' : 'waiting'}
  aria-label="Игровой стол"
>
  {#if profileId}
    <TableCharacterPane {isMaster} {profileId} {assets} />
  {/if}

  <section class="table-center" aria-label="Сцена">
    <div class="table-scene-header">
      <div class="table-scene-name">
        {#if isUnknown}
          <FieldLabel as="p"><span>Сцена</span></FieldLabel>
          <BlockTitle data-testid="scene-title">Не загружена</BlockTitle>
        {:else if sceneActive}
          <FieldLabel as="p">
            <span class="table-scene-players" data-testid="scene-players">
              Активная сцена{#if isMaster && data?.scene.player_ids}{' · '}<b>
                  {describeScenePlayers(data.scene.player_ids)}
                </b>{/if}
            </span>
          </FieldLabel>
          <BlockTitle data-testid="scene-title">{sceneTitle || '\u00a0'}</BlockTitle>
        {:else if isLoading}
          <FieldLabel as="p"><span>Сцена</span></FieldLabel>
          <BlockTitle data-testid="scene-title">{'\u00a0'}</BlockTitle>
        {:else}
          <FieldLabel as="p"><span>Сцена · <b>не начата</b></span></FieldLabel>
          <BlockTitle>{isMaster ? 'Сцена не запущена' : 'Ждём мастера'}</BlockTitle>
        {/if}
      </div>
      <div class="table-scene-actions">
        {#if isMaster && sceneActive}
          <SecondaryButton
            aria-pressed={panelOpen}
            data-pressed={panelOpen}
            data-toggles-panel
            onclick={togglePanel}
            data-testid="master-panel-toggle"
          >
            <Icon name="sliders" />
            Панель мастера
          </SecondaryButton>
          <SecondaryButton
            tone={endConfirm ? 'confirm' : 'danger'}
            disabled={ending || offline}
            onclick={endScene}
            data-testid="end-scene-button"
            data-confirm={endConfirm}
          >
            <Icon name="stop" filled />
            {ending ? 'Завершаем…' : endConfirm ? 'Точно завершить?' : 'Завершить сцену'}
          </SecondaryButton>
        {/if}
        <IconButton icon="question" label="Правила" data-testid="rules-button" onclick={() => (rulesOpen = true)} />
      </div>
    </div>

    {#if gameTable.errorMessage}
      <p class="table-error" role="alert" data-testid="table-error">{gameTable.errorMessage}</p>
    {/if}

    <div class="table-stage">
      {#if isUnknown || (offline && sceneActive && !data)}
        <div class="table-view" data-testid="table-connection-wait">
          <div class="table-view-empty is-message"><ConnectionWait /></div>
        </div>
      {:else if isFailed}
        <div class="table-view" data-testid="table-load-error">
          <div class="table-view-empty is-message">
            <NoticeBox role="alert">
              Не удалось загрузить сцену
              {#snippet actions()}
                <SecondaryButton data-testid="table-load-retry" onclick={gameTable.retryScene}>
                  <Icon name="retry" />Повторить
                </SecondaryButton>
              {/snippet}
            </NoticeBox>
          </div>
        </div>
      {:else if isLoading}
        <div class="table-view" data-testid="table-loading">
          <div class="table-view-empty is-message">
            <CornerLoader>Идёт загрузка…</CornerLoader>
          </div>
        </div>
      {:else if !sceneActive}
        {#if profileId}<TableWaitingView {isMaster} {profileId} />{/if}
      {:else if openPhoto}
        <div
          class="table-view is-photo"
          class:is-master={isMaster}
          class:is-movable={isMaster && openPhoto.source === 'scene'}
          role="dialog"
          aria-label="Фото: {openPhoto.caption || openPhotoIndex + 1}"
          data-testid="photo-viewer"
          data-photo-id={openPhoto.id}
        >
          {#if openPhotoUrl}<img class="table-view-image" src={openPhotoUrl} alt={openPhoto.caption} />{/if}
          <div class="table-view-tag">
            <em>
              Фото {openPhotoIndex + 1} из {photos.length}{#if openPhoto.caption}{' · '}<span>
                  {openPhoto.caption}
                </span>{/if}
            </em>
          </div>
          <div class="table-view-close">
            {#if isMaster}
              {@const shown =
                data?.scene.shown_photo_id === openPhoto.id || data?.scene.shown_location_photo_id === openPhoto.id}
              {#if openPhoto.source === 'scene'}
                {#key openPhoto.id}
                  <ConfirmButton
                    label="Перенести в локацию"
                    question="Точно перенести?"
                    tone="default"
                    title="Фото будет во всех сценах этой локации"
                    data-testid="photo-move-to-location"
                    disabled={moving || offline}
                    onconfirm={() => void movePhotoToLocation(openPhoto.id)}
                  />
                {/key}
              {/if}
              <SecondaryButton
                aria-pressed={shown}
                disabled={showing || offline}
                data-testid="photo-show-everyone"
                data-shown={shown}
                onclick={() => void showPhotoToEveryone(shown ? null : openPhoto.id)}
              >
                <Icon name="screen" />
                {shown ? 'Убрать у всех' : data?.scene.player_ids ? 'Показать участникам' : 'Показать всем'}
              </SecondaryButton>
            {/if}
            <IconButton icon="close" label="Закрыть фото" onclick={closeView} />
          </div>
        </div>
      {:else if openHandout}
        <div
          class="table-view is-photo"
          class:is-master={isMaster}
          role="dialog"
          aria-label="Находка: {openHandout.title}"
          data-testid="handout-viewer"
          data-handout-id={openHandout.id}
        >
          <TableHandout handout={openHandout} imageUrl={assets.url('handout-images', openHandout.imagePath)} />
          <div class="table-view-tag">
            <em>Находка · <span data-testid="handout-viewer-title">{openHandout.title}</span></em>
          </div>
          <div class="table-view-close">
            {#if isMaster && data?.scene.shown_handout_id === openHandout.id}
              <SecondaryButton
                disabled={showing || offline}
                data-testid="handout-hide-everyone"
                onclick={() => void hideHandoutFromEveryone()}
              >
                <Icon name="screen" />
                Убрать у всех
              </SecondaryButton>
            {/if}
            <IconButton icon="close" label="Закрыть находку" data-testid="handout-viewer-close" onclick={closeView} />
          </div>
        </div>
      {:else}
        <div class="table-view" data-testid="map-view">
          {#if selectedMap && profileId}
            <TableMap
              map={selectedMap}
              url={mapUrl}
              view={tableMapView}
              hiddenFromPlayers={mapHidden}
              {isMaster}
              {profileId}
              {assets}
            />
          {:else if data}
            <!-- A player reads the same when the map is hidden: that it exists is the master's secret -->
            <p class="table-view-empty" data-testid="map-empty">Карта для этой сцены не выбрана</p>
          {/if}
          {#if selectedMap}
            <div class="table-view-tag" data-testid="map-tag" data-hidden={mapHidden}>
              <b aria-hidden="true"></b><em>
                Карта · <span>{selectedMap.label}</span>{#if mapHidden}{' · '}скрыта от игроков{/if}
              </em>
            </div>
          {/if}
        </div>
      {/if}

      {#if rollRequest && !ownRoll.busy}
        <TableRollRequest request={rollRequest} folded={!!arrivedRoll} onroll={() => ownRoll.start(rollRequest)} />
      {/if}

      {#if ownRoll.current && onScreen}
        <TableOwnDie {rollerName} />
      {:else if arrivedRoll}
        {#key arrivedRoll.id}
          <TableDie
            rollerName={profiles.nameOf(arrivedRoll.profile_id)}
            label={formatRollLabel(arrivedRoll)}
            value={arrivedRoll.value}
            onsettle={() => {
              settledRollId = arrivedRoll.id
              gameTable.releaseRoll(arrivedRoll.id)
            }}
            ondone={gameTable.dismissArrivedRoll}
          />
        {/key}
      {/if}
    </div>

    {#if sceneActive && data}
      <div class="table-strips">
        {#if gameTable.sceneNpcs.length}
          <TableNpcStrip
            npcs={gameTable.sceneNpcs}
            {isMaster}
            {offline}
            {assets}
            isLimited={data.scene.player_ids !== null}
            onleaveambush={(npcId) => void gameTable.setNpcOnTable(npcId, true, false)}
            onreveal={(npcId, revealed) => void gameTable.setNpcRevealed(npcId, revealed)}
          />
        {/if}
        <TablePhotoStrip
          {photos}
          {isMaster}
          {openPhotoId}
          shownPhotoId={data.scene.shown_photo_id ?? data.scene.shown_location_photo_id}
          {uploading}
          {offline}
          {assets}
          onopen={togglePhoto}
          onaddphotos={choosePhotos}
        />
      </div>
    {/if}

    {#if isMaster && sceneActive && data && panelOpen}
      <TableMasterPanel panel={masterPanel} {data} {assets} onclose={() => (panelOpen = false)} />
    {/if}
  </section>

  {#if profileId}
    <TableRollsPane {profileId} {fallingRollId} requestElsewhere />
  {/if}
</section>

{#if chosenPhotos}
  <TablePhotoTarget
    count={chosenPhotos.files.length}
    locationTitle={chosenPhotos.locationTitle}
    outsiders={data ? outsidersOf(data.scene.player_ids, data.locationReaders) : []}
    onchoose={addPhotos}
    onclose={() => (chosenPhotos = null)}
  />
{/if}

{#if rulesOpen}<RulesDialog {isMaster} onclose={() => (rulesOpen = false)} />{/if}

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

  /* many names in a narrow window: the buttons stay in sight */
  .table-scene-players {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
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

  .table-strips {
    flex: none;
    display: flex;
    gap: 16px;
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

  .table-view-empty.is-message {
    letter-spacing: normal;
    text-transform: none;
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
    pointer-events: none;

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

  /* room for «Показать всем» */
  .table-view.is-photo.is-master {
    .table-view-tag {
      max-width: calc(100% - 240px);
    }
  }

  /* and for «Перенести в локацию» */
  .table-view.is-photo.is-movable {
    .table-view-tag {
      max-width: calc(100% - 420px);
    }
  }

  .table-view-close {
    position: absolute;
    top: 12px;
    right: 12px;
    display: flex;
    gap: 8px;
  }
</style>
