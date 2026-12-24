<script lang="ts">
  import BlockTitle from '../../ui/BlockTitle.svelte'
  import CheckboxField from '../../ui/CheckboxField.svelte'
  import FieldLabel from '../../ui/FieldLabel.svelte'
  import NoticeBox from '../../ui/NoticeBox.svelte'
  import Pill from '../../ui/Pill.svelte'
  import PillList from '../../ui/PillList.svelte'
  import SecondaryButton from '../../ui/SecondaryButton.svelte'
  import SelectField from '../../ui/SelectField.svelte'
  import SavedMark from '../../ui/SavedMark.svelte'
  import TextArea from '../../ui/TextArea.svelte'
  import TextInput from '../../ui/TextInput.svelte'
  import StatusMessage from '../../ui/StatusMessage.svelte'
  import ImageDropTile from '../../ui/ImageDropTile.svelte'
  import Icon from '../../ui/Icon.svelte'
  import { CaptionDrafts } from './caption-drafts.svelte.ts'
  import type { LocationOption, MapItem, NpcOption, PhotoItem } from './types.ts'

  interface Props {
    title: string
    locationId: string
    selectedMapId: string
    mapHidden: boolean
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
    isPersisted: boolean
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
    onPhotoFiles: (files: File[]) => void
    onUploadRejected: (message: string) => void
    onSavePhotoCaption: (photoId: string, caption: string) => Promise<void>
    onTogglePhoto: (photoId: string, hidden: boolean) => void
    onToggleLocationPhoto: (photoId: string, isOpen: boolean) => void
    onDeletePhoto: (photoId: string) => void
    onMovePhoto: (photoId: string) => void
    onToggleNpc: (npcId: string, selected: boolean, ambush: boolean) => void
  }
  let {
    title = $bindable(''),
    locationId = $bindable(''),
    selectedMapId,
    mapHidden = $bindable(),
    sceneLineText = $bindable(''),
    masterNotes = $bindable(''),
    notesSaved,
    locations,
    locationTitle,
    maps,
    photos,
    locationPhotos,
    npcs,
    isPersisted,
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
    onPhotoFiles,
    onUploadRejected,
    onSavePhotoCaption,
    onTogglePhoto,
    onToggleLocationPhoto,
    onDeletePhoto,
    onMovePhoto,
    onToggleNpc,
  }: Props = $props()

  const captionDrafts = new CaptionDrafts()

  let npcMenuOpen = $state(false)
  // Off every time the list opens: a forgotten checkbox would hide the next NPC
  let addToAmbush = $state(false)
  let npcMenu = $state<HTMLElement | null>(null)
  const selectedNpcs = $derived(npcs.filter((npc) => npc.selected))
  const hiddenPhotos = $derived(photos.filter((photo) => photo.hidden).length)
  const hiddenLocationPhotos = $derived(locationPhotos.filter((photo) => photo.hidden).length)

  // Clicks outside the NPC list and Escape close it
  $effect(() => {
    if (!npcMenuOpen) return
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (npcMenu && !npcMenu.contains(event.target as Node)) npcMenuOpen = false
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') npcMenuOpen = false
    }
    window.addEventListener('pointerdown', closeOnOutsideClick)
    window.addEventListener('keydown', closeOnEscape)
    return () => {
      window.removeEventListener('pointerdown', closeOnOutsideClick)
      window.removeEventListener('keydown', closeOnEscape)
    }
  })
</script>

<div class="scene-editor-head">
  <label class="scene-editor-field">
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
  <div class="scene-editor-field">
    <FieldLabel as="label" for="scene-editor-location"><span>Локация</span><span>обязательно</span></FieldLabel>
    <div class="scene-editor-scene-form-location">
      <SelectField
        id="scene-editor-location"
        data-testid="scene-editor-location-select"
        bind:value={locationId}
        onchange={onLocationChange}
      >
        <option value="" disabled>{locations.length ? 'Выбери локацию' : 'Локаций пока нет'}</option>
        {#each locations as location (location.id)}
          <option value={location.id}>{location.title}</option>
        {/each}
      </SelectField>
      <SecondaryButton data-testid="scene-editor-new-location" data-no-blur-save="true" onclick={onCreateLocation}>
        <Icon name="plus" />Новая локация
      </SecondaryButton>
    </div>
  </div>
</div>

{#if isActive}
  <NoticeBox tone="info" icon="sync" data-testid="scene-editor-live-notice">
    Сцена идёт на столе. Карта, фото, NPC, строка сцены и заметки сразу меняются у всех. Удалить сцену и её фото нельзя,
    пока она не завершена.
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
          <button
            class="scene-editor-map-tile"
            class:is-selected={!selectedMapId}
            data-testid="scene-editor-map-option"
            data-map-id=""
            type="button"
            role="radio"
            aria-checked={!selectedMapId}
            onclick={() => onSelectMap('')}
          >
            <i>—</i><span>Без карты</span>
          </button>
          {#each maps as map (map.id)}
            {@const isSelected = selectedMapId === map.id}
            {@const isHidden = isSelected && mapHidden}
            <div class="scene-editor-scene-form-map" class:is-hidden={isHidden}>
              <button
                class="scene-editor-map-tile"
                class:is-selected={isSelected}
                data-testid="scene-editor-map-option"
                data-map-id={map.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onclick={() => onSelectMap(map.id)}
              >
                {#if map.previewUrl}<img src={map.previewUrl} alt="" />{/if}
                <i>{map.number}</i><span>{map.label}</span>
              </button>
              {#if isSelected}
                <button
                  class="scene-editor-tool scene-editor-scene-form-map-visibility"
                  class:is-cyan={!isHidden}
                  class:is-plain={isHidden}
                  data-testid="scene-editor-map-visibility"
                  type="button"
                  aria-pressed={!isHidden}
                  aria-label="{isHidden ? 'Показать игрокам' : 'Скрыть от игроков'}: {map.label}"
                  title={isHidden ? 'Скрыта от игроков. Нажми, чтобы показать' : 'Видят все. Нажми, чтобы скрыть'}
                  onclick={() => {
                    mapHidden = !mapHidden
                    onFieldInput()
                  }}
                >
                  <Icon name={isHidden ? 'eye-off' : 'eye'} />
                </button>
              {/if}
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
            У локации пока нет карт. Сцена запустится с пустым центром стола; карту можно добавить и потом.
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
      <div class="scene-editor-scene-form-npc-menu" bind:this={npcMenu}>
        <button
          class="scene-editor-scene-form-npc-toggle"
          class:is-open={npcMenuOpen}
          data-testid="scene-editor-npc-menu-button"
          type="button"
          aria-expanded={npcMenuOpen}
          aria-controls="scene-editor-npc-list"
          disabled={!isPersisted || !npcs.length}
          onclick={() => {
            npcMenuOpen = !npcMenuOpen
            addToAmbush = false
          }}
        >
          <Icon name="person" />
          <span>{npcs.length ? 'Добавить NPC из базы' : 'В базе пока нет NPC'}</span>
          <Icon name="chevron" />
        </button>
        {#if npcMenuOpen}
          <div
            class="scene-editor-scene-form-npc-list"
            id="scene-editor-npc-list"
            role="group"
            aria-label="NPC из базы"
          >
            <CheckboxField bind:checked={addToAmbush} data-testid="scene-editor-npc-ambush">
              Ставить в засаду: игроки не увидят
            </CheckboxField>
            {#each npcs as npc (npc.id)}
              <button
                class="scene-editor-scene-form-npc-option"
                class:is-selected={npc.selected}
                data-testid="scene-editor-npc-option"
                data-npc-id={npc.id}
                type="button"
                role="checkbox"
                aria-checked={npc.selected}
                disabled={npcBusy}
                onclick={() => onToggleNpc(npc.id, !npc.selected, addToAmbush)}
              >
                <span class="scene-editor-scene-form-checkbox" aria-hidden="true">
                  <Icon name="check" />
                </span>
                <span class="scene-editor-scene-form-npc-portrait" aria-hidden="true">
                  {#if npc.portraitUrl}<img src={npc.portraitUrl} alt="" />{:else}{npc.name.slice(0, 1)}{/if}
                </span>
                <span class="scene-editor-scene-form-npc-name">
                  <b>{npc.name}</b>{#if npc.occupation}<i>{npc.occupation}</i>{/if}
                </span>
              </button>
            {/each}
          </div>
        {/if}
      </div>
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
            <button
              class="scene-editor-tool"
              class:is-cyan={!photo.hidden}
              class:is-plain={photo.hidden}
              data-testid="scene-editor-photo-visibility"
              type="button"
              aria-pressed={!photo.hidden}
              aria-label="{photo.hidden ? 'Показать игрокам' : 'Скрыть от игроков'}: {photo.caption || 'фото'}"
              title={photo.hidden ? 'Скрыто от игроков. Нажми, чтобы показать' : 'Видят все. Нажми, чтобы скрыть'}
              onclick={() => onTogglePhoto(photo.id, !photo.hidden)}
            >
              <Icon name={photo.hidden ? 'eye-off' : 'eye'} />
            </button>
            <button
              class="scene-editor-tool is-plain"
              data-testid="scene-editor-photo-move"
              type="button"
              aria-label="Перенести в локацию: {photo.caption || 'фото'}"
              title="Перенести в локацию: фото будет во всех её сценах"
              disabled={!locationId || imageBusy}
              onclick={() => onMovePhoto(photo.id)}
            >
              <Icon name="place" />
            </button>
            <button
              class="scene-editor-tool"
              data-testid="scene-editor-photo-delete"
              type="button"
              aria-label="Удалить фото: {photo.caption || 'без подписи'}"
              title={photo.canDelete ? 'Удалить фото' : photo.deleteReason}
              disabled={!photo.canDelete || imageBusy}
              onclick={() => onDeletePhoto(photo.id)}
            >
              <Icon name="trash" />
            </button>
          </div>
          <label class="scene-editor-visually-hidden" for="scene-editor-caption-{photo.id}">Подпись фото</label>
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
              <button
                class="scene-editor-tool"
                class:is-cyan={!photo.hidden}
                class:is-plain={photo.hidden}
                data-testid="scene-editor-location-photo-visibility"
                type="button"
                aria-pressed={!photo.hidden}
                aria-label="{photo.hidden ? 'Показать игрокам' : 'Скрыть от игроков'}: {name}"
                title={photo.hidden
                  ? 'Скрыто от игроков. Нажми, чтобы показать во всех сценах локации'
                  : 'Видят все. Нажми, чтобы скрыть во всех сценах локации'}
                onclick={() => onToggleLocationPhoto(photo.id, photo.hidden)}
              >
                <Icon name={photo.hidden ? 'eye-off' : 'eye'} />
              </button>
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
    <label class="scene-editor-visually-hidden" for="scene-editor-line">Стартовый текст строки сцены</label>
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
    <label class="scene-editor-visually-hidden" for="scene-editor-notes">Заметки мастера к сцене</label>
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
  .scene-editor-scene-form-location {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    gap: 8px;
  }

  .scene-editor-scene-form-add-map {
    height: 72px;
  }

  .scene-editor-scene-form-map {
    position: relative;

    .scene-editor-map-tile {
      width: 100%;
    }
  }

  .scene-editor-scene-form-map.is-hidden {
    img {
      opacity: 0.25;
      filter: grayscale(1);
    }
  }

  .scene-editor-scene-form-map-visibility {
    position: absolute;
    z-index: 1;
    top: 6px;
    right: 6px;
  }

  .scene-editor-scene-form-npc-option:focus-visible {
    outline: 2px solid var(--cyan);
    outline-offset: 1px;
  }

  .scene-editor-scene-form-npc-menu {
    position: relative;
  }

  .scene-editor-scene-form-npc-toggle {
    width: 100%;
    height: 32px;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 10px;
    border: 0;
    border-radius: var(--radius-s);
    background: var(--surface-input);
    box-shadow: inset 0 0 0 1px var(--line);
    color: var(--text-2);
    cursor: pointer;
    font: 400 13px/1 var(--font-text);
    text-align: left;
    transition:
      box-shadow 0.2s,
      color 0.2s;

    span {
      flex: 1;
    }

    :global(.icon:last-child) {
      width: 14px;
      height: 14px;
      color: var(--text-muted);
      transition: transform 0.2s;
    }
  }

  .scene-editor-scene-form-npc-toggle.is-open {
    box-shadow: inset 0 0 0 1px var(--cyan);
    color: var(--text-strong);

    :global(.icon:last-child) {
      transform: rotate(180deg);
    }
  }

  .scene-editor-scene-form-npc-toggle:focus-visible {
    box-shadow:
      inset 0 0 0 1px var(--cyan),
      0 0 0 3px color-mix(in srgb, var(--cyan) 15%, transparent);
    outline: none;
  }

  .scene-editor-scene-form-npc-toggle:disabled {
    color: var(--text-faint);
    cursor: default;
  }

  .scene-editor-scene-form-npc-list {
    position: absolute;
    z-index: 4;
    top: calc(100% + 4px);
    right: 0;
    left: 0;
    max-height: 280px;
    display: flex;
    flex-direction: column;
    overflow-y: auto;
    padding: 4px;
    background: var(--surface-disabled);
    box-shadow:
      inset 0 0 0 1px var(--line),
      0 16px 40px var(--shadow-depth);
  }

  .scene-editor-scene-form-npc-option {
    min-height: 44px;
    display: grid;
    grid-template-columns: 16px 32px minmax(0, 1fr);
    align-items: center;
    gap: 10px;
    padding: 6px 8px;
    border: 0;
    background: transparent;
    color: inherit;
    cursor: pointer;
    text-align: left;
  }

  .scene-editor-scene-form-checkbox {
    width: 16px;
    height: 16px;
    display: grid;
    place-items: center;
    box-shadow: inset 0 0 0 1px var(--text-muted);
    color: transparent;

    :global(.icon) {
      width: 12px;
      height: 12px;
      stroke-width: 3;
    }
  }

  .scene-editor-scene-form-npc-option.is-selected {
    .scene-editor-scene-form-checkbox {
      background: var(--red);
      box-shadow: none;
      color: var(--bg);
    }
  }

  .scene-editor-scene-form-npc-portrait {
    width: 32px;
    height: 32px;
    display: grid;
    place-items: center;
    overflow: hidden;
    background: var(--surface-tile);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--cyan) 30%, transparent);
    color: var(--text-muted);
    font: 500 13px/1 var(--font-display);

    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      object-position: 50% 20%;
    }
  }

  .scene-editor-scene-form-npc-name {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;

    b,
    i {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    b {
      color: var(--text);
      font: 500 13px/1.2 var(--font-text);
    }

    i {
      color: var(--text-muted);
      font: 500 11px/1.2 var(--font-mono);
      font-style: normal;
      letter-spacing: 0.1em;
      text-transform: uppercase;
    }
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

  @media (hover: hover) {
    .scene-editor-scene-form-npc-toggle:hover:not(:disabled) {
      box-shadow: inset 0 0 0 1px var(--cyan);
      color: var(--text-strong);
    }

    .scene-editor-scene-form-npc-option:hover:not(:disabled) {
      background: color-mix(in srgb, var(--cyan) 8%, transparent);
    }
  }
</style>
