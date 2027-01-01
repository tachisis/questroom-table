<script lang="ts">
  import BlockTitle from '../../ui/BlockTitle.svelte'
  import CheckboxField from '../../ui/CheckboxField.svelte'
  import FieldLabel from '../../ui/FieldLabel.svelte'
  import NoticeBox from '../../ui/NoticeBox.svelte'
  import Pill from '../../ui/Pill.svelte'
  import PillList from '../../ui/PillList.svelte'
  import PlayerPicker from '../../ui/PlayerPicker.svelte'
  import SecondaryButton from '../../ui/SecondaryButton.svelte'
  import SavedMark from '../../ui/SavedMark.svelte'
  import TextArea from '../../ui/TextArea.svelte'
  import TextInput from '../../ui/TextInput.svelte'
  import StatusMessage from '../../ui/StatusMessage.svelte'
  import ImageDropTile from '../../ui/ImageDropTile.svelte'
  import Icon from '../../ui/Icon.svelte'
  import IconButton from '../../ui/IconButton.svelte'
  import MapTile from '../../ui/MapTile.svelte'
  import NpcPicker from '../../ui/NpcPicker.svelte'
  import { profiles } from '../../stores/profiles.svelte.ts'
  import { activeIn, hasPlayers, outsidersWarning, type PlayerList } from '../table/scene-players.ts'
  import SceneEditorLocationPicker from './SceneEditorLocationPicker.svelte'
  import { CaptionDrafts } from './caption-drafts.svelte.ts'
  import type { LocationOption, MapItem, NpcOption, PhotoItem } from './types.ts'

  interface Props {
    // null while the scene is not saved
    sceneId: string | null
    title: string
    locationId: string
    selectedMapId: string
    playerIds: PlayerList
    // Those who know the location but do not play
    outsiders: string[]
    onChoosePlayers: (chosen: string[]) => void
    sceneLineText: string
    masterNotes: string
    notesSaved: boolean
    locations: LocationOption[]
    locationTitle: string
    maps: MapItem[]
    photos: PhotoItem[]
    // They stand after the photos of the scene on the table
    locationPhotos: Omit<PhotoItem, 'canDelete' | 'deleteReason'>[]
    npcs: NpcOption[]
    isActive: boolean
    titleError: boolean
    imageBusy: boolean
    imageError: string
    npcBusy: boolean
    onFieldInput: () => void
    // Players see these two while the scene is on the table
    onSceneTextInput: (field: 'title' | 'sceneLineText') => void
    onFieldBlur: (event: FocusEvent) => void
    onLocationChange: () => void
    onSelectMap: (mapId: string) => void
    onOpenLocation: () => void
    onCreateLocation: () => void
    onShowLocations: (ids: string[]) => void
    onPhotoFiles: (files: File[]) => void
    onUploadRejected: (message: string) => void
    onSavePhotoCaption: (photoId: string, caption: string) => Promise<void>
    onTogglePhoto: (photoId: string, hidden: boolean) => void
    onToggleMap: (mapId: string, isOpen: boolean) => void
    onToggleLocationPhoto: (photoId: string, isOpen: boolean) => void
    onDeletePhoto: (photoId: string) => void
    onMovePhoto: (photoId: string) => void
    onToggleNpc: (npcId: string, selected: boolean, ambush: boolean) => void
  }
  let {
    sceneId,
    title = $bindable(''),
    locationId = $bindable(''),
    selectedMapId,
    playerIds,
    outsiders,
    onChoosePlayers,
    sceneLineText = $bindable(''),
    masterNotes = $bindable(''),
    notesSaved,
    locations,
    locationTitle,
    maps,
    photos,
    locationPhotos,
    npcs,
    isActive,
    titleError,
    imageBusy,
    imageError,
    npcBusy,
    onFieldInput,
    onSceneTextInput,
    onFieldBlur,
    onLocationChange,
    onSelectMap,
    onOpenLocation,
    onCreateLocation,
    onShowLocations,
    onPhotoFiles,
    onUploadRejected,
    onSavePhotoCaption,
    onTogglePhoto,
    onToggleMap,
    onToggleLocationPhoto,
    onDeletePhoto,
    onMovePhoto,
    onToggleNpc,
  }: Props = $props()

  const isPersisted = $derived(sceneId !== null)
  const captionDrafts = new CaptionDrafts()

  // Off every time the list opens: a forgotten checkbox would hide the next NPC
  let addToAmbush = $state(false)
  const selectedNpcs = $derived(npcs.filter((npc) => npc.selected))
  const hiddenPhotos = $derived(photos.filter((photo) => photo.hidden).length)
  const hiddenLocationPhotos = $derived(locationPhotos.filter((photo) => photo.hidden).length)
</script>

<label class="scene-editor-field scene-editor-scene-form-title">
  <FieldLabel><span>Название сцены</span><span>{isPersisted ? '' : 'новая'}</span></FieldLabel>
  <TextInput
    variant="title"
    error={titleError}
    data-testid="scene-editor-title-input"
    bind:value={title}
    placeholder="Например, «Встреча у ворот»"
    oninput={() => onSceneTextInput('title')}
    onblur={onFieldBlur}
  />
</label>

<div class="scene-editor-scene-form-top">
  <SceneEditorLocationPicker
    {sceneId}
    {locations}
    {locationId}
    onchoose={(id) => {
      locationId = id
      onLocationChange()
    }}
    oncreate={onCreateLocation}
    onshow={onShowLocations}
  />
  <section class="scene-editor-block" data-testid="scene-editor-players">
    <PlayerPicker
      players={profiles.players}
      title="Кто играет"
      asBlock
      chosen={activeIn(playerIds)}
      onchange={onChoosePlayers}
      itemTestId="scene-editor-player"
    />
    {#if !hasPlayers(playerIds)}
      <StatusMessage tone="error" icon="alert" data-testid="scene-editor-players-empty">
        Выбери хотя бы одного игрока, иначе сцена не сохранится.
      </StatusMessage>
    {:else if playerIds}
      <StatusMessage>Остальные увидят экран ожидания.</StatusMessage>
    {/if}
    {#if outsiders.length}
      <StatusMessage tone="info" icon="info" data-testid="scene-editor-outsiders">
        {outsidersWarning(outsiders)}
      </StatusMessage>
    {/if}
  </section>
</div>

{#if isActive}
  <NoticeBox tone="info" icon="sync" data-testid="scene-editor-live-notice">
    Сцена идёт на столе. Карта, фото, NPC, строка сцены и заметки сразу меняются у всех, кто играет. Удалить сцену и её
    фото нельзя, пока она не завершена.
  </NoticeBox>
{/if}

<div class="scene-editor-columns">
  <div class="scene-editor-column">
    <section class="scene-editor-block" aria-labelledby="scene-editor-map-title">
      <div class="scene-editor-block-heading">
        <BlockTitle as="h3" id="scene-editor-map-title">Стартовая карта</BlockTitle>
        <FieldLabel><span>{locationTitle || 'нет локации'} · <b>{maps.length}</b></span></FieldLabel>
      </div>
      {#if locationId}
        <div class="scene-editor-maps" role="radiogroup" aria-labelledby="scene-editor-map-title">
          <MapTile
            number="—"
            label="Без карты"
            selected={!selectedMapId}
            data-testid="scene-editor-map-option"
            data-map-id=""
            onclick={() => onSelectMap('')}
          />
          {#each maps as map (map.id)}
            {@const isSelected = selectedMapId === map.id}
            <div class="scene-editor-scene-form-map">
              <MapTile
                number={String(map.number)}
                label={map.label}
                url={map.previewUrl}
                selected={isSelected}
                concealed={map.hidden}
                data-testid="scene-editor-map-option"
                data-map-id={map.id}
                onclick={() => onSelectMap(map.id)}
              />
              <span class="scene-editor-scene-form-map-visibility">
                <IconButton
                  icon={map.hidden ? 'eye-off' : 'eye'}
                  label="{map.hidden ? 'Показать игрокам' : 'Скрыть от игроков'}: {map.label}"
                  lit={!map.hidden}
                  aria-pressed={!map.hidden}
                  title={map.hidden
                    ? 'Скрыта от игроков. Нажми, чтобы показать на столе и в «Материалах»'
                    : 'Видят все. Нажми, чтобы скрыть на столе и в «Материалах»'}
                  data-testid="scene-editor-map-visibility"
                  onclick={() => onToggleMap(map.id, map.hidden)}
                />
              </span>
            </div>
          {/each}
          <button
            class="scene-editor-dashed-tile scene-editor-scene-form-add-map"
            data-testid="scene-editor-add-map-button"
            type="button"
            onclick={onOpenLocation}
          >
            <Icon name="plus" />Карта в локацию
          </button>
        </div>
        {#if !maps.length}
          <StatusMessage>
            У локации пока нет карт. Вместо карты на столе откроется первое доступное фото, а если фото нет, центр
            останется пустым. Карту можно добавить и потом.
          </StatusMessage>
        {/if}
      {:else}
        <StatusMessage>
          {locations.length
            ? 'Сначала выбери локацию.'
            : 'Локаций пока нет. Нажми «Новая локация»: сцена подождёт, пока ты её создашь.'}
        </StatusMessage>
      {/if}
    </section>

    <section class="scene-editor-block" aria-labelledby="scene-editor-npc-title">
      <div class="scene-editor-block-heading">
        <BlockTitle as="h3" id="scene-editor-npc-title">NPC на столе</BlockTitle>
        <FieldLabel><span>выбрано · <b>{selectedNpcs.length}</b></span></FieldLabel>
      </div>
      {#if selectedNpcs.length}
        <PillList aria-label="NPC сцены">
          {#each selectedNpcs as npc (npc.id)}
            <Pill
              tone="selected"
              data-testid="scene-editor-npc-pill"
              data-npc-id={npc.id}
              avatar={{ url: npc.portraitUrl, letter: npc.name.slice(0, 1) }}
              toggle={{
                icon: 'mask',
                label: npc.ambush ? `Вывести из засады: ${npc.name}` : `Спрятать в засаду: ${npc.name}`,
                pressed: npc.ambush ?? false,
                testId: 'scene-editor-npc-ambush-toggle',
                disabled: npcBusy,
                onclick: () => onToggleNpc(npc.id, true, !npc.ambush),
              }}
              remove={{
                label: `Убрать со стола: ${npc.name}`,
                testId: 'scene-editor-npc-remove',
                disabled: npcBusy,
                onclick: () => onToggleNpc(npc.id, false, false),
              }}
            >
              {npc.name}
            </Pill>
          {/each}
        </PillList>
      {:else}
        <StatusMessage>
          {isPersisted ? 'Пока никого. Добавь NPC из общей базы.' : 'NPC можно добавить после сохранения сцены.'}
        </StatusMessage>
      {/if}
      <NpcPicker
        {npcs}
        label={npcs.length ? 'Добавить NPC из базы' : 'В базе пока нет NPC'}
        disabled={!isPersisted || !npcs.length}
        busy={npcBusy}
        buttonTestId="scene-editor-npc-menu-button"
        optionTestId="scene-editor-npc-option"
        onopen={() => (addToAmbush = false)}
        onchange={(id, selected) => onToggleNpc(id, selected, addToAmbush)}
      >
        {#snippet header()}
          <CheckboxField bind:checked={addToAmbush} data-testid="scene-editor-npc-ambush">
            Ставить в засаду: игроки не увидят
          </CheckboxField>
        {/snippet}
      </NpcPicker>
    </section>
  </div>

  <section class="scene-editor-block is-fill" aria-labelledby="scene-editor-photo-title">
    <div class="scene-editor-block-heading">
      <BlockTitle as="h3" id="scene-editor-photo-title">Фото сцены</BlockTitle>
      <FieldLabel><span>{photos.length} · скрыто <b>{hiddenPhotos}</b></span></FieldLabel>
    </div>
    <div class="scene-editor-photos">
      {#each photos as photo (photo.id)}
        <div
          class="scene-editor-photo"
          class:is-hidden={photo.hidden}
          data-testid="scene-editor-photo"
          data-photo-id={photo.id}
          data-hidden={photo.hidden}
        >
          {#if photo.previewUrl}
            <img src={photo.previewUrl} alt="" />
          {:else}
            <span class="scene-editor-photo-missing" aria-hidden="true">///</span>
          {/if}
          {#if photo.hidden}
            <span class="scene-editor-hidden-badge"><Icon name="eye-off" />Скрыто</span>
          {/if}
          <div class="scene-editor-scene-form-photo-tools">
            <IconButton
              icon={photo.hidden ? 'eye-off' : 'eye'}
              label="{photo.hidden ? 'Показать игрокам' : 'Скрыть от игроков'}: {photo.caption || 'фото'}"
              lit={!photo.hidden}
              aria-pressed={!photo.hidden}
              title={photo.hidden ? 'Скрыто от игроков. Нажми, чтобы показать' : 'Видят все. Нажми, чтобы скрыть'}
              data-testid="scene-editor-photo-visibility"
              onclick={() => onTogglePhoto(photo.id, !photo.hidden)}
            />
            <IconButton
              icon="place"
              label="Перенести в локацию: {photo.caption || 'фото'}"
              title="Перенести в локацию: фото будет во всех её сценах"
              data-testid="scene-editor-photo-move"
              disabled={!locationId || imageBusy}
              onclick={() => onMovePhoto(photo.id)}
            />
            <IconButton
              icon="trash"
              tone="alert"
              label="Удалить фото: {photo.caption || 'без подписи'}"
              title={photo.canDelete ? 'Удалить фото' : photo.deleteReason}
              data-testid="scene-editor-photo-delete"
              disabled={!photo.canDelete || imageBusy}
              onclick={() => onDeletePhoto(photo.id)}
            />
          </div>
          <label class="visually-hidden" for="scene-editor-caption-{photo.id}">Подпись фото</label>
          <input
            class="scene-editor-scene-form-caption"
            id="scene-editor-caption-{photo.id}"
            data-testid="scene-editor-photo-caption"
            bind:value={() => captionDrafts.read(photo.id, photo.caption), (text) => captionDrafts.edit(photo.id, text)}
            placeholder="Подпись"
            onkeydown={(event) => {
              if (event.key === 'Enter') event.currentTarget.blur()
            }}
            onblur={(event) =>
              void captionDrafts.saveOnBlur(photo.id, event.currentTarget, (text) =>
                onSavePhotoCaption(photo.id, text),
              )}
          />
        </div>
      {/each}
      <ImageDropTile
        label="Добавить фото"
        hint={isPersisted ? 'перетащи сюда · до 50 КБ' : 'после сохранения сцены'}
        testId="scene-editor-photo-upload"
        multiple
        disabled={!isPersisted}
        busy={imageBusy}
        onFiles={onPhotoFiles}
        onRejected={onUploadRejected}
      />
    </div>
    {#if imageError}
      <StatusMessage tone="error" data-testid="scene-editor-upload-error" data-status="error" role="alert">
        {imageError}
      </StatusMessage>
    {/if}
    {#if locationPhotos.length}
      <div class="scene-editor-block-heading">
        <BlockTitle as="h3" id="scene-editor-location-photo-title">Фото локации</BlockTitle>
        <FieldLabel><span>{locationPhotos.length} · скрыто <b>{hiddenLocationPhotos}</b></span></FieldLabel>
      </div>
      <div class="scene-editor-photos" role="group" aria-labelledby="scene-editor-location-photo-title">
        {#each locationPhotos as photo, index (photo.id)}
          {@const name = photo.caption || `Фото ${index + 1}`}
          <div
            class="scene-editor-photo"
            class:is-hidden={photo.hidden}
            data-testid="scene-editor-location-photo"
            data-photo-id={photo.id}
            data-hidden={photo.hidden}
          >
            {#if photo.previewUrl}
              <img src={photo.previewUrl} alt="" />
            {:else}
              <span class="scene-editor-photo-missing" aria-hidden="true">///</span>
            {/if}
            {#if photo.hidden}
              <span class="scene-editor-hidden-badge"><Icon name="eye-off" />Скрыто</span>
            {/if}
            {#if photo.caption}<p class="scene-editor-photo-caption">{photo.caption}</p>{/if}
            <div class="scene-editor-scene-form-photo-tools">
              <IconButton
                icon={photo.hidden ? 'eye-off' : 'eye'}
                label="{photo.hidden ? 'Показать игрокам' : 'Скрыть от игроков'}: {name}"
                lit={!photo.hidden}
                aria-pressed={!photo.hidden}
                title={photo.hidden
                  ? 'Скрыто от игроков. Нажми, чтобы показать во всех сценах локации'
                  : 'Видят все. Нажми, чтобы скрыть во всех сценах локации'}
                data-testid="scene-editor-location-photo-visibility"
                onclick={() => onToggleLocationPhoto(photo.id, photo.hidden)}
              />
            </div>
          </div>
        {/each}
      </div>
      <div>
        <SecondaryButton
          data-testid="scene-editor-edit-location-photos"
          data-no-blur-save="true"
          onclick={onOpenLocation}
        >
          <Icon name="pencil" />Изменить в «Материалах»
        </SecondaryButton>
      </div>
    {/if}
  </section>
</div>

<div class="scene-editor-columns">
  <section class="scene-editor-block" aria-labelledby="scene-editor-line-title">
    <div class="scene-editor-block-heading">
      <BlockTitle as="h3" id="scene-editor-line-title">Строка сцены</BlockTitle>
      <FieldLabel><span>внизу стола при запуске</span></FieldLabel>
    </div>
    <label class="visually-hidden" for="scene-editor-line">Стартовый текст строки сцены</label>
    <textarea
      class="scene-editor-scene-line"
      id="scene-editor-line"
      data-testid="scene-editor-line-input"
      bind:value={sceneLineText}
      rows="2"
      placeholder="Что игроки прочтут внизу стола, когда сцена начнётся"
      oninput={() => onSceneTextInput('sceneLineText')}
      onblur={onFieldBlur}></textarea>
  </section>
  <section class="scene-editor-block" aria-labelledby="scene-editor-notes-title">
    <div class="scene-editor-block-heading">
      <BlockTitle as="h3" id="scene-editor-notes-title">Заметки мастера</BlockTitle>
      <FieldLabel>
        <SavedMark visible={notesSaved} />
        <span class="scene-editor-private"><Icon name="lock" />видишь только ты</span>
      </FieldLabel>
    </div>
    <label class="visually-hidden" for="scene-editor-notes">Заметки мастера к сцене</label>
    <TextArea
      id="scene-editor-notes"
      data-testid="scene-editor-notes-input"
      bind:value={masterNotes}
      rows={3}
      placeholder="Что должно случиться, кто что знает, чего не говорить"
      oninput={onFieldInput}
      onblur={onFieldBlur}
    />
  </section>
</div>

<style>
  .scene-editor-scene-form-title {
    flex: none;
  }

  .scene-editor-scene-form-top {
    flex: none;
    display: grid;
    grid-template-columns: minmax(0, 1fr) clamp(208px, 16vw, 232px);
    gap: 16px;
  }

  .scene-editor-scene-form-add-map {
    height: 72px;
  }

  .scene-editor-scene-form-map {
    position: relative;
  }

  .scene-editor-scene-form-map-visibility {
    position: absolute;
    z-index: 1;
    top: 6px;
    right: 6px;
  }

  .scene-editor-scene-form-photo-tools {
    position: absolute;
    z-index: 2;
    top: 6px;
    right: 6px;
    display: flex;
    gap: 4px;
  }

  .scene-editor-scene-form-caption {
    position: absolute;
    z-index: 1;
    right: 0;
    bottom: 0;
    left: 0;
    width: 100%;
    height: 32px;
    padding: 10px 8px 0;
    border: 0;
    background: linear-gradient(transparent, color-mix(in srgb, var(--bg) 90%, transparent) 60%);
    color: var(--text);
    font: 500 11px/1.2 var(--font-mono);
    letter-spacing: 0.1em;
    outline: none;
    text-transform: uppercase;
  }

  .scene-editor-scene-form-caption::placeholder {
    color: var(--text-muted);
  }

  .scene-editor-scene-form-caption:focus-visible {
    background: color-mix(in srgb, var(--bg) 95%, transparent);
    box-shadow: inset 0 0 0 1px var(--cyan);
  }
</style>
